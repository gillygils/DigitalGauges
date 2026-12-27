// First-light test for the NHD-2.1-480480AF-ASXP on an ESP32-S3 N16R8.
//
// Arduino IDE settings: Board "ESP32S3 Dev Module", Flash Mode "QIO 80MHz",
// Flash Size "16MB", PSRAM "OPI PSRAM". Serial Monitor at 115200.
//
// Stage 1: "all pixels on" command (white). Needs power, the startup wires and
//          the sync/clock wires, but not the colour wires.
// Stage 2: solid red, green, blue, white, then colour bars.
// Stage 3: a sweeping demo needle.

#include <Arduino.h>
#include <math.h>
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_rgb.h"
#include "esp_rom_gpio.h"
#include "soc/gpio_sig_map.h"
#include "board_pins.h"
#include "panel_init.h"

static const int W = 480;
static const int H = 480;
static const uint32_t PIXEL_CLOCK_HZ = 16000000;  // datasheet: 18 MHz typical

static esp_lcd_panel_handle_t panel = nullptr;
static uint16_t *fb[2] = {nullptr, nullptr};
static SemaphoreHandle_t frameDone = nullptr;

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
  digitalWrite(PIN_CS, HIGH);
  digitalWrite(PIN_RESET, HIGH);
  pinMode(PIN_CS, OUTPUT);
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
}

// Hands the shared SCL/SDA pins back to the LCD peripheral as red data bits.
static void attachSharedRedPins() {
  esp_rom_gpio_connect_out_signal(PIN_R4, LCD_DATA_OUT14_IDX, false, false);
  esp_rom_gpio_connect_out_signal(PIN_R5, LCD_DATA_OUT15_IDX, false, false);
}

// ---------- pixel output ----------

static bool IRAM_ATTR onFrameDone(esp_lcd_panel_handle_t, const esp_lcd_rgb_panel_event_data_t *, void *) {
  BaseType_t woken = pdFALSE;
  xSemaphoreGiveFromISR(frameDone, &woken);
  return woken == pdTRUE;
}

static esp_err_t startRgb() {
  esp_lcd_rgb_panel_config_t cfg = {};
  cfg.clk_src = LCD_CLK_SRC_DEFAULT;
  cfg.timings.pclk_hz = PIXEL_CLOCK_HZ;
  cfg.timings.h_res = W;
  cfg.timings.v_res = H;
  // Porches from the datasheet's recommended timing table.
  cfg.timings.hsync_front_porch = 40;
  cfg.timings.hsync_back_porch = 60;
  cfg.timings.hsync_pulse_width = 20;
  cfg.timings.vsync_front_porch = 10;
  cfg.timings.vsync_back_porch = 10;
  cfg.timings.vsync_pulse_width = 6;
  cfg.timings.flags.pclk_active_neg = 1;  // change on falling edge, panel samples on rising
  cfg.data_width = 16;
  cfg.bits_per_pixel = 16;
  cfg.num_fbs = 2;
  cfg.bounce_buffer_size_px = W * 10;  // avoids picture drift when PSRAM is busy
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

  esp_err_t err = esp_lcd_new_rgb_panel(&cfg, &panel);
  if (err != ESP_OK) return err;

  frameDone = xSemaphoreCreateBinary();
  esp_lcd_rgb_panel_event_callbacks_t cbs = {};
  cbs.on_frame_buf_complete = onFrameDone;
  if ((err = esp_lcd_rgb_panel_register_event_callbacks(panel, &cbs, nullptr)) != ESP_OK) return err;
  if ((err = esp_lcd_panel_reset(panel)) != ESP_OK) return err;
  if ((err = esp_lcd_panel_init(panel)) != ESP_OK) return err;
  return esp_lcd_rgb_panel_get_frame_buffer(panel, 2, (void **)&fb[0], (void **)&fb[1]);
}

static int backIndex = 1;

// Shows the back buffer, then waits until the old one is free to draw in.
static void present() {
  xSemaphoreTake(frameDone, 0);
  esp_lcd_panel_draw_bitmap(panel, 0, 0, W, H, fb[backIndex]);
  xSemaphoreTake(frameDone, pdMS_TO_TICKS(100));
  xSemaphoreTake(frameDone, pdMS_TO_TICKS(100));
  backIndex ^= 1;
}

static constexpr uint16_t rgb(uint8_t r, uint8_t g, uint8_t b) {
  return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3);
}

static void fill(uint16_t color) {
  uint16_t *p = fb[backIndex];
  for (int i = 0; i < W * H; i++) p[i] = color;
}

static void showSolid(const char *name, uint16_t color) {
  Serial.printf("  %s\n", name);
  fill(color);
  present();
  delay(1500);
}

static void colorBars() {
  const uint16_t bars[8] = {rgb(255, 255, 255), rgb(255, 255, 0), rgb(0, 255, 255), rgb(0, 255, 0),
                            rgb(255, 0, 255), rgb(255, 0, 0), rgb(0, 0, 255), rgb(0, 0, 0)};
  uint16_t *p = fb[backIndex];
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) p[y * W + x] = bars[x / 60];
  present();
}

// ---------- demo needle ----------

static void drawLine(float x0, float y0, float x1, float y1, int thick, uint16_t color) {
  int steps = (int)(fmaxf(fabsf(x1 - x0), fabsf(y1 - y0)) + 1);
  uint16_t *p = fb[backIndex];
  for (int i = 0; i <= steps; i++) {
    int cx = lroundf(x0 + (x1 - x0) * i / steps);
    int cy = lroundf(y0 + (y1 - y0) * i / steps);
    for (int dy = -thick / 2; dy <= thick / 2; dy++)
      for (int dx = -thick / 2; dx <= thick / 2; dx++) {
        int x = cx + dx, y = cy + dy;
        if (x >= 0 && x < W && y >= 0 && y < H) p[y * W + x] = color;
      }
  }
}

// value 0..1 sweeps 270 degrees clockwise from lower left
static void drawRadial(float value, float r0, float r1, int thick, uint16_t color) {
  float a = (135.0f + 270.0f * value) * DEG_TO_RAD;
  float c = cosf(a), s = sinf(a);
  drawLine(240 + c * r0, 240 + s * r0, 240 + c * r1, 240 + s * r1, thick, color);
}

static void drawGauge(float value) {
  fill(rgb(0, 0, 0));
  for (int i = 0; i <= 40; i++) {
    bool major = (i % 5) == 0;
    drawRadial(i / 40.0f, major ? 190 : 208, 228, major ? 6 : 2,
               i >= 35 ? rgb(255, 40, 30) : rgb(230, 230, 230));
  }
  drawRadial(value, -35, 180, 6, rgb(255, 110, 0));
}

// ---------- main ----------

static void halt(const char *msg) {
  while (true) {
    Serial.printf("STOPPED: %s\n", msg);
    delay(3000);
  }
}

void setup() {
  Serial.begin(115200);
  delay(1500);
  Serial.printf("\nNHD-2.1-480480AF-ASXP test on %s, flash %u MB, PSRAM %u KB\n", ESP.getChipModel(),
                (unsigned)(ESP.getFlashChipSize() >> 20), (unsigned)(ESP.getPsramSize() >> 10));
  if (!psramFound()) halt("no PSRAM. Set Tools > PSRAM > OPI PSRAM and upload again.");

  // CS must be high before the pixel lines start toggling.
  digitalWrite(PIN_CS, HIGH);
  pinMode(PIN_CS, OUTPUT);
  digitalWrite(PIN_CS, HIGH);

  // Clocks run first, so stage 1 does not depend on the panel's own timing.
  esp_err_t err = startRgb();
  if (err != ESP_OK) halt(esp_err_to_name(err));

  Serial.println("Stage 1: startup commands, then all pixels on. Expect WHITE for 4 seconds.");
  sendPanelInit();
  spiWrite9(false, CMD_ALL_PIXELS_ON);
  delay(4000);
  spiWrite9(false, CMD_NORMAL_MODE);
  attachSharedRedPins();

  Serial.println("Stage 2: RGB data. Expect red, green, blue, white, then bars.");
  showSolid("red", rgb(255, 0, 0));
  showSolid("green", rgb(0, 255, 0));
  showSolid("blue", rgb(0, 0, 255));
  showSolid("white", rgb(255, 255, 255));
  Serial.println("  colour bars");
  colorBars();
  delay(4000);

  Serial.println("Stage 3: sweeping needle.");
}

void loop() {
  static uint32_t frames = 0, last = millis();
  drawGauge(0.5f - 0.5f * cosf(millis() / 1500.0f));
  present();
  frames++;
  if (millis() - last >= 5000) {
    Serial.printf("running, %.1f fps\n", frames * 1000.0f / (millis() - last));
    frames = 0;
    last = millis();
  }
}
