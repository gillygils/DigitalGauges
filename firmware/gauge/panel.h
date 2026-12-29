// Starts the screen and swaps its two picture buffers.
// Same startup as display_test, which is the version proven on hardware.
#pragma once
#include <Arduino.h>
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_rgb.h"
#include "driver/gpio.h"
#include "esp_rom_gpio.h"
#include "soc/gpio_sig_map.h"
#include "board_pins.h"
#include "panel_init.h"

static const int W = 480;
static const int H = 480;

static esp_lcd_panel_handle_t panel = nullptr;
static uint16_t *fb[2] = {nullptr, nullptr};
static SemaphoreHandle_t frameDone = nullptr;
static volatile uint32_t refreshCount = 0;
static int onScreen = 0;  // which buffer is showing

// ---------- startup commands: 3-wire SPI, 9 bits, sampled on rising SCL ----------

static void spiWrite9(bool isData, uint8_t value) {
  uint16_t word = (isData ? 0x100 : 0) | value;
  digitalWrite(PIN_CS, LOW);
  delayMicroseconds(1);
  for (int bit = 8; bit >= 0; bit--) {
    digitalWrite(PIN_SCL, LOW);
    digitalWrite(PIN_SDA, (word >> bit) & 1);
    delayMicroseconds(1);
    digitalWrite(PIN_SCL, HIGH);
    delayMicroseconds(1);
  }
  digitalWrite(PIN_SCL, LOW);
  delayMicroseconds(1);
  digitalWrite(PIN_CS, HIGH);
  delayMicroseconds(1);
}

static void sendPanelInit() {
  pinMode(PIN_RESET, OUTPUT);
  pinMode(PIN_SCL, OUTPUT);
  pinMode(PIN_SDA, OUTPUT);
  digitalWrite(PIN_CS, HIGH);
  digitalWrite(PIN_SCL, LOW);

  digitalWrite(PIN_RESET, HIGH);
  delay(10);
  digitalWrite(PIN_RESET, LOW);
  delay(10);
  digitalWrite(PIN_RESET, HIGH);
  delay(120);

  for (const PanelCmd &c : PANEL_INIT) {
    spiWrite9(false, c.cmd);
    for (int i = 0; i < c.len; i++) spiWrite9(true, c.data[i]);
    if (c.delayMs) delay(c.delayMs);
  }

  // Hand the shared SCL/SDA pins back to the LCD peripheral as red data bits.
  esp_rom_gpio_connect_out_signal(PIN_R4, LCD_DATA_OUT14_IDX, false, false);
  esp_rom_gpio_connect_out_signal(PIN_R5, LCD_DATA_OUT15_IDX, false, false);
}

// ---------- pixel output ----------

static bool IRAM_ATTR onFrameDone(esp_lcd_panel_handle_t, const esp_lcd_rgb_panel_event_data_t *, void *) {
  BaseType_t woken = pdFALSE;
  refreshCount = refreshCount + 1;
  xSemaphoreGiveFromISR(frameDone, &woken);
  return woken == pdTRUE;
}

static esp_err_t startRgb(uint32_t pixelClockHz) {
  esp_lcd_rgb_panel_config_t cfg = {};
  cfg.clk_src = LCD_CLK_SRC_DEFAULT;
  cfg.timings.pclk_hz = pixelClockHz;
  cfg.timings.h_res = W;
  cfg.timings.v_res = H;
  cfg.timings.hsync_front_porch = 40;
  cfg.timings.hsync_back_porch = 60;
  cfg.timings.hsync_pulse_width = 20;
  cfg.timings.vsync_front_porch = 10;
  cfg.timings.vsync_back_porch = 10;
  cfg.timings.vsync_pulse_width = 6;
  cfg.timings.flags.pclk_active_neg = 1;  // tuneScreen() then turns the clock over
  cfg.data_width = 16;
  cfg.bits_per_pixel = 16;
  cfg.num_fbs = 2;
  cfg.bounce_buffer_size_px = W * 10;
  cfg.hsync_gpio_num = (gpio_num_t)PIN_HS;
  cfg.vsync_gpio_num = (gpio_num_t)PIN_VS;
  cfg.de_gpio_num = (gpio_num_t)PIN_DE;
  cfg.pclk_gpio_num = (gpio_num_t)PIN_PCLK;
  cfg.disp_gpio_num = GPIO_NUM_NC;
  const int data[16] = {PIN_B1, PIN_B2, PIN_B3, PIN_B4, PIN_B5,
                        PIN_G0, PIN_G1, PIN_G2, PIN_G3, PIN_G4, PIN_G5,
                        PIN_R1, PIN_R2, PIN_R3, PIN_R4, PIN_R5};
  for (int i = 0; i < 16; i++) cfg.data_gpio_nums[i] = (gpio_num_t)data[i];
  cfg.flags.fb_in_psram = 1;

  frameDone = xSemaphoreCreateBinary();
  if (!frameDone) return ESP_ERR_NO_MEM;
  esp_err_t err = esp_lcd_new_rgb_panel(&cfg, &panel);
  if (err != ESP_OK) return err;
  esp_lcd_rgb_panel_event_callbacks_t cbs = {};
  cbs.on_frame_buf_complete = onFrameDone;
  if ((err = esp_lcd_rgb_panel_register_event_callbacks(panel, &cbs, nullptr)) != ESP_OK) return err;
  if ((err = esp_lcd_panel_reset(panel)) != ESP_OK) return err;
  if ((err = esp_lcd_panel_init(panel)) != ESP_OK) return err;
  return esp_lcd_rgb_panel_get_frame_buffer(panel, 2, (void **)&fb[0], (void **)&fb[1]);
}

struct StartArgs {
  uint32_t hz;
  TaskHandle_t caller;
  esp_err_t err;
};

static void startTask(void *p) {
  StartArgs *a = (StartArgs *)p;
  a->err = startRgb(a->hz);
  xTaskNotifyGive(a->caller);
  vTaskDelete(nullptr);
}

// The screen's interrupts run on whichever core starts it. Starting it on core 0
// leaves core 1, where loop() runs, free for drawing.
static esp_err_t startPanel(uint32_t pixelClockHz) {
  // CS must be high before the pixel lines start toggling.
  digitalWrite(PIN_CS, HIGH);
  pinMode(PIN_CS, OUTPUT);
  digitalWrite(PIN_CS, HIGH);

  StartArgs a = {pixelClockHz, xTaskGetCurrentTaskHandle(), ESP_FAIL};
  if (xTaskCreatePinnedToCore(startTask, "panel", 8192, &a, 5, nullptr, 0) != pdPASS) return ESP_ERR_NO_MEM;
  ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
  if (a.err == ESP_OK) sendPanelInit();
  return a.err;
}

// Fine tuning for the wires between the ESP32 and the screen. Works while it runs.
//   flipEdge  send the pixel clock upside down, so the screen reads the color
//             wires half a clock earlier or later
//   drive     how hard the pins push, 0 (weakest) to 3
static void tuneScreen(bool flipEdge, int mhz, int drive) {
  static const int PINS[] = {PIN_PCLK, PIN_DE, PIN_HS, PIN_VS, PIN_B1, PIN_B2, PIN_B3, PIN_B4, PIN_B5, PIN_G0,
                             PIN_G1,   PIN_G2, PIN_G3, PIN_G4, PIN_G5, PIN_R1, PIN_R2, PIN_R3, PIN_R4, PIN_R5};
  for (int pin : PINS) gpio_set_drive_capability((gpio_num_t)pin, (gpio_drive_cap_t)drive);
  esp_rom_gpio_connect_out_signal(PIN_PCLK, LCD_PCLK_IDX, flipEdge, false);
  esp_lcd_rgb_panel_set_pclk(panel, mhz * 1000000);
}

// Smooth red, green, blue and gray ramps. Neighboring pixels differ by one step, so
// any bright dots or lines are pixels the screen read wrongly.
static void drawRamps(uint16_t *out) {
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      int v = (x * 235) / (W - 1) + (y % 120) / 6, band = y / 120;
      uint16_t r = band == 0 || band == 3 ? v >> 3 : 0, g = band == 1 || band == 3 ? v >> 2 : 0, b = band >= 2 ? v >> 3 : 0;
      out[y * W + x] = r << 11 | g << 5 | b;
    }
}

// Shows a finished buffer. Returns once the other one is free to draw in.
static void showBuffer(void *buf) {
  esp_lcd_panel_draw_bitmap(panel, 0, 0, W, H, buf);
  onScreen = buf == fb[1] ? 1 : 0;
  xSemaphoreTake(frameDone, 0);  // drop any signal from before this swap
  xSemaphoreTake(frameDone, pdMS_TO_TICKS(100));
}
