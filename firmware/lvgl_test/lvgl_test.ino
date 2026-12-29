// LVGL smoothness test for the NHD-2.1-480480AF-ASXP on an ESP32-S3 N16R8.
//
// Needs the "lvgl" library, version 9.6.0. LVGL's settings are in build_opt.h,
// so no lv_conf.h is needed.
//
// Arduino IDE settings: Board "ESP32S3 Dev Module", Flash Mode "QIO 80MHz",
// Flash Size "16MB", PSRAM "OPI PSRAM". Serial Monitor at 115200.
//
// Draws three faces two ways, 8 seconds each, then prints a table:
//   LVGL  LVGL draws everything
//   FAST  the routine in fast.h draws the needles and numbers

#include <Arduino.h>
#include "esp_heap_caps.h"
#include "panel.h"
#include "scene.h"
#include "fast.h"

static const uint32_t PIXEL_CLOCK_HZ = 16000000;  // 18 MHz glitched on jumper wires
static const char *const METHOD_NAMES[] = {"LVGL", "FAST"};
static const int METHOD_COUNT = 2;
static const uint32_t STEP_MS = 8000;

struct Result {
  float refreshHz, fps, avgMs, worstMs;
  uint32_t missed;
};
static Result results[METHOD_COUNT][SCENE_COUNT];

static lv_display_t *display = nullptr;
static uint16_t *sceneBackground = nullptr;
static uint32_t waitedUs = 0;

static uint32_t tickMs() { return millis(); }

static void flush(lv_display_t *d, const lv_area_t *, uint8_t *pixels) {
  if (lv_display_flush_is_last(d)) {
    uint32_t t = micros();
    showBuffer(pixels);
    waitedUs += micros() - t;
  }
  lv_display_flush_ready(d);
}

static void halt(const char *msg) {
  while (true) {
    Serial.printf("STOPPED: %s\n", msg);
    delay(3000);
  }
}

// Draws one frame and returns the time it took, without the wait for the screen.
static uint32_t drawFrame(bool fast) {
  waitedUs = 0;
  uint32_t t = micros();
  if (fast) {
    int back = onScreen ^ 1;
    moveDials(millis());
    fastDrawFrame(fb[back], back);
    uint32_t w = micros();
    showBuffer(fb[back]);
    waitedUs = micros() - w;
  } else {
    updateScene(millis());
    lv_refr_now(display);
  }
  return micros() - t - waitedUs;
}

static void prepare(bool fast) {
  if (fast) {
    for (int i = 0; i < 2; i++) {
      int back = onScreen ^ 1;
      fastDrawAll(fb[back], back);
      showBuffer(fb[back]);
    }
  } else if (lv_display_get_buf_active(display)->data == (uint8_t *)fb[onScreen]) {
    // LVGL is about to draw in the buffer that is showing, so show the other one.
    memcpy(fb[onScreen ^ 1], fb[onScreen], W * H * 2);
    showBuffer(fb[onScreen ^ 1]);
  }
}

static Result runStep(int scene, bool fast) {
  loadScene(scene, sceneBackground);
  prepare(fast);
  // The first LVGL frames redraw everything. Do not count them.
  for (int i = 0; i < 10; i++) drawFrame(fast);

  uint32_t frames = 0, worst = 0, startRefresh = refreshCount;
  uint64_t total = 0;
  uint32_t start = micros(), elapsed = 0;
  while ((elapsed = micros() - start) < STEP_MS * 1000) {
    uint32_t us = drawFrame(fast);
    // If nothing changed there was no swap to wait for, so wait here instead.
    if (waitedUs == 0) {
      xSemaphoreTake(frameDone, 0);
      xSemaphoreTake(frameDone, pdMS_TO_TICKS(100));
    }
    total += us;
    if (us > worst) worst = us;
    frames++;
  }
  uint32_t refreshes = refreshCount - startRefresh;
  Result r;
  r.refreshHz = refreshes * 1e6f / elapsed;
  r.fps = frames * 1e6f / elapsed;
  r.avgMs = total / 1000.0f / frames;
  r.worstMs = worst / 1000.0f;
  r.missed = refreshes > frames ? refreshes - frames : 0;
  return r;
}

static void printResults() {
  Serial.println("\n===== RESULTS =====");
  Serial.println("method  face                     screen Hz   fps    draw avg  draw worst  missed");
  for (int m = 0; m < METHOD_COUNT; m++)
    for (int s = 0; s < SCENE_COUNT; s++) {
      const Result &r = results[m][s];
      Serial.printf("%-6s  %-23s  %8.1f  %5.1f  %6.1f ms  %7.1f ms  %6u\n", METHOD_NAMES[m], SCENE_NAMES[s], r.refreshHz,
                    r.fps, r.avgMs, r.worstMs, (unsigned)r.missed);
    }
  Serial.println("===================\n");
}

void setup() {
  Serial.begin(115200);
  delay(1500);
  Serial.printf("\nLVGL %d.%d.%d test on %s, PSRAM %u KB\n", LVGL_VERSION_MAJOR, LVGL_VERSION_MINOR, LVGL_VERSION_PATCH,
                ESP.getChipModel(), (unsigned)(ESP.getPsramSize() >> 10));
  if (!psramFound()) halt("no PSRAM. Set Tools > PSRAM > OPI PSRAM and upload again.");

  esp_err_t err = startPanel(PIXEL_CLOCK_HZ);
  if (err != ESP_OK) halt(esp_err_to_name(err));

  const size_t bytes = W * H * 2;
  sceneBackground = (uint16_t *)heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM);
  if (!sceneBackground) halt("not enough PSRAM for the background picture");

  lv_init();
  lv_tick_set_cb(tickMs);
  display = lv_display_create(W, H);
  if (!display) halt("LVGL could not start");
  lv_display_set_color_format(display, LV_COLOR_FORMAT_RGB565);
  // fb[0] is on screen first, so LVGL starts by drawing in fb[1].
  lv_display_set_buffers(display, fb[1], fb[0], bytes, LV_DISPLAY_RENDER_MODE_DIRECT);
  lv_display_set_flush_cb(display, flush);
  if (!fastBegin()) halt("could not prepare the digits");
}

void loop() {
  for (int m = 0; m < METHOD_COUNT; m++)
    for (int s = 0; s < SCENE_COUNT; s++) {
      Serial.printf("%s, %s...\n", METHOD_NAMES[m], SCENE_NAMES[s]);
      results[m][s] = runStep(s, m == 1);
    }
  printResults();
}
