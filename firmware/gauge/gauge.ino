// The gauge. Shows faces made by the design app, with simulated readings for now.
//
// Arduino IDE settings: Board "ESP32S3 Dev Module", Flash Mode "QIO 80MHz",
// Flash Size "16MB", PSRAM "OPI PSRAM", USB CDC On Boot "Disabled".
//
// Send faces from the PC with firmware/tools/send_face.html. No extra libraries.

#include <Arduino.h>
#include "esp_heap_caps.h"
#include "panel.h"
#include "draw.h"
#include "store.h"
#include "link.h"

static const uint32_t PIXEL_CLOCK_HZ = 16000000;  // 18 MHz glitched on jumper wires
static const uint32_t SERIAL_BAUD = 921600;

static FaceStore store;
static FaceDrawer drawer;
static Face face;
static uint8_t *faceData = nullptr;  // null when there is no face to show
static int currentSlot = -1;
static bool nightMode = false, lostSensors = false;

static void halt(const char *msg) {
  while (true) {
    Serial.printf("STOPPED: %s\n", msg);
    delay(3000);
  }
}

// ---------- readings ----------

// Simulated until the CAN and sensor code exists. Same order and units as SOURCE_NAMES.
static void readSources(float *v) {
  static const float LOW_END[] = {0, 800, 60, -70, 0.78f, 220, 70, 11.4f};
  static const float HIGH_END[] = {230, 7400, 118, 175, 1.2f, 480, 560, 15.4f};
  float t = millis() / 1000.0f;
  for (int i = 0; i < SOURCE_COUNT; i++)
    v[i] = lostSensors ? NAN : LOW_END[i] + (HIGH_END[i] - LOW_END[i]) * (0.5f - 0.5f * cosf(t * (0.6f + 0.07f * i) + i));
}

// ---------- showing faces ----------

static void fillScreen(uint16_t color) {
  for (int k = 0; k < 2; k++) {
    int back = onScreen ^ 1;
    for (int i = 0; i < W * H; i++) fb[back][i] = color;
    showBuffer(fb[back]);
  }
}

static void redrawAll() {
  float v[SOURCE_COUNT];
  readSources(v);
  drawer.update(v, 1000, nightMode);
  for (int k = 0; k < 2; k++) {
    int back = onScreen ^ 1;
    drawer.drawAll(fb[back], back);
    showBuffer(fb[back]);
  }
}

// Takes over `data`. Returns null, or what is wrong. The old face stays if it fails.
static const char *useFace(uint8_t *data, uint32_t size) {
  static FaceReader reader;
  static Face next;
  const char *error = reader.read(data, size, next);
  if (error) {
    free(data);
    return error;
  }
  face = next;
  free(faceData);
  faceData = data;
  drawer.setFace(&face);
  redrawAll();
  return nullptr;
}

static bool showSlot(int slot) {
  uint32_t size = 0;
  uint8_t *data = store.load(slot, size);
  if (!data || useFace(data, size)) return false;
  currentSlot = slot;
  store.choose(slot);
  return true;
}

// With no faces stored: a plain ring, so it is clear the gauge itself is running.
static void drawWaiting() {
  uint16_t *out = fb[onScreen ^ 1];
  float spin = millis() * 0.12f;
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      int dx = x - 240, dy = y - 240, d = dx * dx + dy * dy;
      uint16_t c = 0;
      if (d > 190 * 190 && d < 200 * 200) c = fmodf(fastAngle(dx, dy) - spin + 72000000, 360) < 60 ? 0xFB60 : 0x2945;
      out[y * W + x] = c;
    }
  showBuffer(out);
}

// ---------- messages from the PC ----------

struct Host : LinkHost {
  Link *link = nullptr;

  void send(const char *text) override { Serial.printf("%s\n", text); }

  void describe() override {
    Serial.printf("@GAUGE {\"link\":%d,\"format\":%d,\"screen\":[%d,%d],\"maxBytes\":%u,\"slots\":%d,\"current\":%d,\"night\":%s,\"faces\":[",
                  LINK_VERSION, FACE_FORMAT, W, H, (unsigned)MAX_FACE_BYTES, SLOTS, currentSlot, nightMode ? "true" : "false");
    bool first = true;
    for (int i = 0; i < SLOTS; i++) {
      if (!store.used(i)) continue;
      Serial.printf("%s{\"slot\":%d,\"name\":\"", first ? "" : ",", i);
      for (const char *p = store.name(i); *p; p++) {
        if (*p == '"' || *p == '\\') Serial.print('\\');
        if ((uint8_t)*p >= 32) Serial.print(*p);
      }
      Serial.print("\"}");
      first = false;
    }
    Serial.print("]}\n");
  }

  uint8_t *faceBuffer(uint32_t size) override {
    if (!store.hasRoom()) {
      link->say("@ERROR the gauge is full. Delete a face first");
      return nullptr;
    }
    uint8_t *p = (uint8_t *)heap_caps_malloc(size, MALLOC_CAP_SPIRAM);
    if (!p) link->say("@ERROR the gauge is out of memory");
    return p;
  }
  void faceCancelled(uint8_t *data) override { free(data); }

  void faceArrived(uint8_t *data, uint32_t size) override {
    // The new face is checked before anything is changed.
    static Face checked;
    static FaceReader reader;
    const char *error = reader.read(data, size, checked);
    if (error) {
      free(data);
      link->say("@ERROR %s", error);
      return;
    }
    // Writing flash stops the picture memory from being read, so go dark first.
    link->say("@SAVING");
    fillScreen(0);
    int slot = store.save(data, size, checked.name);
    delay(50);  // lets the screen settle before the picture returns
    useFace(data, size);
    if (slot < 0) {
      link->say("@ERROR the face could not be saved");
      return;
    }
    currentSlot = slot;
    store.choose(slot);
    link->say("@SAVED %d", slot);
  }

  void show(int slot) override {
    if (showSlot(slot)) link->say("@DONE");
    else link->say("@ERROR there is no face there");
  }
  void remove(int slot) override {
    if (!store.used(slot)) {
      link->say("@ERROR there is no face there");
      return;
    }
    store.remove(slot);
    if (slot == currentSlot) {
      currentSlot = -1;
      int other = store.next(slot);
      if (other < 0 || !showSlot(other)) {
        free(faceData);
        faceData = nullptr;
      }
    }
    link->say("@DONE");
  }
  void night(bool on) override {
    nightMode = on;
    if (faceData) redrawAll();
    link->say("@DONE");
  }
  void lost(bool on) override {
    lostSensors = on;
    link->say("@DONE");
  }
};

static Host host;
static Link pcLink(host);

static void readSerial() {
  static uint8_t in[1024];
  int n;
  while ((n = Serial.available()) > 0) {
    n = Serial.read(in, n < (int)sizeof in ? n : sizeof in);
    if (n <= 0) break;
    pcLink.feed(in, n, millis());
  }
  pcLink.tick(millis());
}

// ---------- main ----------

void setup() {
  host.link = &pcLink;
  Serial.setRxBufferSize(16384);
  Serial.begin(SERIAL_BAUD);
  delay(300);
  if (!psramFound()) halt("no PSRAM. Set Tools > PSRAM > OPI PSRAM and upload again.");
  if (!store.begin()) halt("the face storage is missing. Upload the whole gauge folder again.");
  esp_err_t err = startPanel(PIXEL_CLOCK_HZ);
  if (err != ESP_OK) halt(esp_err_to_name(err));
  int slot = store.chosen();
  if (slot >= 0) showSlot(slot);
  Serial.println(faceData ? "Gauge ready" : "Gauge ready, no faces stored yet");
}

void loop() {
  readSerial();
  if (!faceData) {
    drawWaiting();
    return;
  }

  static uint32_t last = micros(), reported = millis(), frames = 0, worst = 0;
  uint32_t start = micros();
  float ms = (start - last) / 1000.0f;
  last = start;
  float v[SOURCE_COUNT];
  readSources(v);
  int back = onScreen ^ 1;
  drawer.update(v, ms > 200 ? 200 : ms, nightMode);
  drawer.drawChanges(fb[back], back);
  uint32_t took = micros() - start;
  if (took > worst) worst = took;
  showBuffer(fb[back]);

  frames++;
  if (millis() - reported >= 5000) {
    if (!pcLink.receiving())
      Serial.printf("@FPS %.1f %.1f\n", frames * 1000.0f / (millis() - reported), worst / 1000.0f);
    reported = millis();
    frames = worst = 0;
  }
}
