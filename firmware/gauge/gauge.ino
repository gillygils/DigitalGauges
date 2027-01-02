// The gauge. Shows faces made by the design app, with readings from sensors and CAN.
// Until a car setup is saved it shows made-up readings.
//
// Arduino IDE settings: Board "ESP32S3 Dev Module", Flash Mode "QIO 80MHz",
// Flash Size "16MB", PSRAM "OPI PSRAM", USB CDC On Boot "Disabled",
// Partition Scheme "16M Flash (3MB APP/9.9MB FATFS)".
//
// Send faces and set up sensors from the PC with firmware/tools/gauge_tool.html,
// over USB or Wi-Fi, or from the design app over Bluetooth. No extra libraries.

#include <Arduino.h>
#include "esp_heap_caps.h"
#include "panel.h"
#include "draw.h"
#include "store.h"
#include "hardware.h"
#include "esp_log.h"
#include "link.h"
#include "wireless.h"
#include "unpack.h"
#include "code_screen.h"
#include "version.h"

// How the screen is driven. Can be changed from gauge_tool.html, because it depends on the wiring.
struct ScreenTuning {
  // Edge 1 cleared colored dots from photos. 18 MHz was only tried with edge 0, and glitched.
  uint8_t edge = 1, mhz = 16, drive = 2;
};
static ScreenTuning tuning;
static char gaugeName[MAX_GAUGE_NAME + 1] = "";  // chosen by the owner, or empty
static const uint32_t SERIAL_BAUD = 921600;

static FaceStore store;
static FaceDrawer drawer;
static Face face;
static uint8_t *faceData = nullptr;  // null when there is no face to show
static int currentSlot = -1;
static bool patternOn = false;
static uint32_t patternAt = 0;
static bool nightMode = false, lostSensors = false;
static bool demoOn = false;  // made-up readings on request, until a restart

static void halt(const char *msg) {
  while (true) {
    Serial.printf("STOPPED: %s\n", msg);
    delay(3000);
  }
}

// ---------- readings ----------

static Preferences setupPrefs;
static Setup setup_;            // only loop() uses it
static char setupText[MAX_SETUP_BYTES + 1] = "";
enum Origin : uint8_t { FROM_NOWHERE, FROM_DEMO, FROM_SENSOR, FROM_SIGNAL, FROM_OBD };
static const char *const ORIGIN_NAMES[] = {"", "demo", "sensor", "can", "obd"};
static float readings[READING_COUNT];  // see face.h for the order
static Origin origins[SLOT_COUNT];

static void demoReadings() {
  static const float LOW_END[] = {0, 800, 5, -70, 0.78f, 220, 70, 11.4f, 0, 60, 10};
  static const float HIGH_END[] = {230, 7400, 130, 175, 1.2f, 480, 560, 15.4f, 100, 135, 60};
  float t = millis() / 1000.0f;
  for (int i = SOURCE_COUNT; i < READING_COUNT; i++) readings[i] = NAN;
  for (int i = SOURCE_COUNT; i < SLOT_COUNT; i++) origins[i] = FROM_NOWHERE;
  for (int i = 0; i < SOURCE_COUNT; i++) {
    // Temperatures and fuel take 40 seconds, so there is time to see each scene.
    float rate = i == 2 || i >= 8 ? 0.157f : 0.6f + 0.07f * i;
    readings[i] = LOW_END[i] + (HIGH_END[i] - LOW_END[i]) * (0.5f - 0.5f * cosf(t * rate + i));
    origins[i] = FROM_DEMO;
  }
  // Only the face knows a sensible range for the owner's own readings.
  if (!faceData) return;
  for (int i = 0; i < face.channelCount; i++) {
    const Channel &c = face.channels[i];
    if (!c.custom[0]) continue;
    float v = c.demoLow + (c.demoHigh - c.demoLow) * (0.5f - 0.5f * cosf(t * (0.6f + 0.07f * i) + i));
    readings[FACE_SLOT + i] = v;
    for (int k = 0; k < setup_.customCount; k++)
      if (!strcmp(c.custom, setup_.custom[k])) {
        readings[SOURCE_COUNT + k] = v;
        origins[SOURCE_COUNT + k] = FROM_DEMO;
      }
  }
}

static bool madeUp() { return setup_.demo || demoOn; }

// Fuel moves about in the tank, so the level follows slowly.
static void steadyFuel(float &level) {
  static float steady = NAN;
  static uint32_t last = 0;
  uint32_t now = millis();
  float ms = now - last;
  last = now;
  if (isnan(level) || isnan(steady)) steady = level;
  else steady += (level - steady) * (1 - expf(-ms / 10000));
  level = steady;
}

// Fills `readings`. A sensor wins over CAN, which wins over K-line. NAN means no data. Real and made-up
// readings are never mixed.
static void readSources() {
  if (madeUp()) {
    demoReadings();
  } else {
    float volts[ADC_INPUTS];
    bool hasSensor[SLOT_COUNT] = {};
    for (int i = 0; i < ADC_INPUTS; i++) volts[i] = adcSmooth[i];
    for (float &v : readings) v = NAN;
    xSemaphoreTake(carLock, portMAX_DELAY);
    uint32_t now = millis();
    for (int i = 0; i < SLOT_COUNT; i++) {
      bool own;
      readings[i] = car.value(i, now, own);
      if (!own && isnan(readings[i])) readings[i] = kline.value(i, now);
      origins[i] = own ? FROM_SIGNAL : isnan(readings[i]) ? FROM_NOWHERE : FROM_OBD;
    }
    xSemaphoreGive(carLock);
    sensorValues(setup_, volts, readings, hasSensor);
    for (int i = 0; i < SLOT_COUNT; i++)
      if (hasSensor[i]) origins[i] = FROM_SENSOR;
    steadyFuel(readings[8]);
    customForFace(setup_, faceData ? &face : nullptr, readings);
  }
  if (lostSensors)
    for (float &v : readings) v = NAN;
}

static bool anyLive();
static bool anyWatch();

// Asks the car only for what the face shows and no sensor gives, which keeps those fast.
static void updateWanted() {
  uint32_t want = 0;
  if (anyLive()) want = (1u << SOURCE_COUNT) - 1;
  else if (faceData)
    for (int i = 0; i < face.channelCount; i++)
      if (face.channels[i].source < SOURCE_COUNT) want |= 1u << face.channels[i].source;
  for (int i = 0; i < setup_.inputCount; i++)
    if (setup_.inputs[i].source < SOURCE_COUNT) want &= ~(1u << setup_.inputs[i].source);
  xSemaphoreTake(carLock, portMAX_DELAY);
  car.want(want);
  car.watch(anyWatch());
  kline.want(want);
  kline.watch(anyWatch());
  xSemaphoreGive(carLock);
}

static void applySetup(const Setup &s) {
  setup_ = s;
  for (int i = 0; i < ADC_INPUTS; i++) adcSmoothMs[i] = 0;
  for (int i = 0; i < s.inputCount; i++) adcSmoothMs[s.inputs[i].input] = s.inputs[i].smoothMs;
  xSemaphoreTake(carLock, portMAX_DELAY);
  kline.stop();  // they can share pins
  car.configure(s, millis());
  kline.configure(s, millis());
  xSemaphoreGive(carLock);
  updateWanted();
}

static void loadSetup() {
  static Setup s;
  static SetupReader reader;
  setupPrefs.begin("setup", false);
  size_t n = setupPrefs.getBytesLength("json");
  if (n && n <= MAX_SETUP_BYTES) setupPrefs.getBytes("json", setupText, n);
  s = {};
  // A new gauge shows made-up readings. A damaged setup shows none.
  if (!n) s.demo = true;
  else if (reader.read(setupText, strlen(setupText), s)) s = {};
  applySetup(s);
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
  readSources();
  drawer.update(readings, 1000, nightMode);
  for (int k = 0; k < 2; k++) {
    int back = onScreen ^ 1;
    drawer.drawAll(fb[back], back);
    showBuffer(fb[back]);
  }
}

// Takes over `data`. Returns null, or what is wrong. The old face stays if it fails.
static const char *useFace(uint8_t *data, uint32_t size) {
  static FaceReader reader;
  static Face &next = *new Face;  // this large, it goes in PSRAM and leaves internal memory for Bluetooth
  const char *error = reader.read(data, size, next);
  if (error) {
    free(data);
    return error;
  }
  face = next;
  free(faceData);
  faceData = data;
  drawer.setFace(&face);
  updateWanted();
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

// With no faces stored: a turning ring, and what to do next.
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
  drawText(out, SETUP_TEXT, 198);
  showBuffer(out);
}

// ---------- messages from the PC or phone ----------

static const char *shownName() { return gaugeName[0] ? gaugeName : wireless.network; }

static void printEscaped(Print &to, const char *text) {
  for (const char *p = text; *p; p++) {
    if (*p == '"' || *p == '\\') to.print('\\');
    if ((uint8_t)*p >= 32) to.print(*p);
  }
}

struct Host : LinkHost {
  Link *link = nullptr;
  Print *out = nullptr;
  bool usb = false;
  bool liveOn = false, watchOn = false;
  uint32_t liveAt = 0, watchAt = 0, liveSent = 0, watchSent = 0;

  void report();  // sends live readings if they were asked for

  void send(const char *text) override { out->printf("%s\n", text); }

  void printList(const char *key, const char *const *names, int count) {
    out->printf("\"%s\":[", key);
    for (int i = 0; i < count; i++) out->printf("%s\"%s\"", i ? "," : "", names[i]);
    out->print("],");
  }

  void describe() override {
    out->printf("@GAUGE {\"id\":\"%s\",\"name\":\"", wireless.id);
    printEscaped(*out, shownName());
    out->printf("\",\"version\":\"%s\",\"link\":%d,\"format\":%d,\"screen\":[%d,%d],\"maxBytes\":%u,\"slots\":%d,\"current\":%d,\"night\":%s,\"demo\":%s,\"deflate\":true,\"warnStyles\":[\"whole\",\"past\",\"fade\",\"bands\"],",
                  FIRMWARE_VERSION, LINK_VERSION, FACE_FORMAT, W, H, (unsigned)MAX_FACE_BYTES, SLOTS, currentSlot, nightMode ? "true" : "false", madeUp() ? "true" : "false");
    // So the app never sends a face this program would refuse.
    printList("parts", PART_NAMES, PART_COUNT);
    printList("sources", SOURCE_NAMES, SOURCE_COUNT);
    static const char *const EXTRAS[] = {"i4", "show", "backgrounds", "flash", "outline", "custom", "looks", "reveal", "i4background", "canbits", "canspeeds", "kline"};
    printList("extras", EXTRAS, 12);
    printList("motions", MOTION_NAMES, MOTION_COUNT);
    out->print("\"faces\":[");
    bool first = true;
    for (int i = 0; i < SLOTS; i++) {
      if (!store.used(i)) continue;
      out->printf("%s{\"slot\":%d,\"name\":\"", first ? "" : ",", i);
      printEscaped(*out, store.name(i));
      out->print("\"}");
      first = false;
    }
    out->print("]}\n");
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

  void faceArrived(uint8_t *data, uint32_t size) override {
    // The new face is checked before anything is changed.
    static Face &checked = *new Face;  // in PSRAM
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

  void setupArrived(uint8_t *data, uint32_t size) override {
    static Setup s;
    static SetupReader reader;
    static char text[MAX_SETUP_BYTES + 1];
    for (uint32_t i = 0; i < size; i++) text[i] = data[i] < 32 ? ' ' : (char)data[i];
    text[size] = 0;
    free(data);
    const char *error = reader.read(text, size, s);
    if (error) {
      link->say("@ERROR %s", error);
      return;
    }
    fillScreen(0);  // writing flash disturbs the picture
    bool saved = setupPrefs.putBytes("json", text, size) == size;
    delay(50);
    if (saved) {
      strcpy(setupText, text);
      applySetup(s);
    }
    if (faceData) redrawAll();
    if (saved) link->say("@SAVED 0");
    else link->say("@ERROR the setup could not be saved");
  }
  void sendSetup() override {
    out->print("@CURRENT ");
    out->print(setupText[0] ? setupText : "{\"version\":1,\"demo\":true,\"inputs\":[],\"can\":{\"mode\":\"off\",\"signals\":[]}}");
    out->print("\n");
  }
  void live(bool on) override {
    liveAt = millis();
    if (liveOn != on) {
      liveOn = on;
      updateWanted();
    }
  }
  void watch(bool on) override {
    watchAt = millis();
    if (watchOn != on) {
      watchOn = on;
      updateWanted();
    }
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

  void demo(bool on) override {
    demoOn = on;
    link->say("@DONE");
  }
  void rename(const char *name) override {
    snprintf(gaugeName, sizeof gaugeName, "%s", name);
    setupPrefs.putString("name", gaugeName);
    wireless.rename(gaugeName);
    link->say("@DONE");
  }
  void sendScreen() override {
    out->printf("@SCREEN {\"edge\":%d,\"mhz\":%d,\"drive\":%d}\n", tuning.edge, tuning.mhz, tuning.drive);
  }
  void screen(int edge, int mhz, int drive) override {
    tuning.edge = edge;
    tuning.mhz = mhz;
    tuning.drive = drive;
    setupPrefs.putBytes("screen", &tuning, sizeof tuning);
    tuneScreen(edge, mhz, drive);
    link->say("@DONE");
  }
  // The page repeats this too, so the pattern cannot get stuck on the screen.
  void pattern(bool on) override {
    patternOn = on;
    patternAt = millis();
  }

  bool locked() override { return !usb && wireless.locked(); }
  void askForCode() override { wireless.askForCode(); }
  bool tryCode(uint32_t code) override { return wireless.tryCode(code); }
  bool unpackFace(const uint8_t *in, uint32_t size, uint8_t *to, uint32_t toSize) override { return unpack(in, size, to, toSize); }

  // Only someone with the cable may see or change the wireless settings.
  bool needsUsb() {
    if (!usb) link->say("@ERROR wireless settings can only be changed over USB");
    return usb;
  }
  void sendRadio() override {
    if (!needsUsb()) return;
    out->printf("@RADIO {\"mode\":\"%s\",\"running\":%s,\"failed\":%s,\"network\":\"%s\",\"password\":\"%s\",\"address\":\"http://192.168.4.1\",\"phones\":%d}\n",
                RADIO_NAMES[wireless.mode], wireless.running ? "true" : "false", wireless.failed ? "true" : "false", wireless.network,
                wireless.password, wireless.phones);
  }
  void radio(const char *mode) override {
    if (!needsUsb()) return;
    for (int i = 0; i < 3; i++)
      if (!strcmp(mode, RADIO_NAMES[i])) {
        wireless.choose((Radio)i);
        link->say("@DONE");
        return;
      }
    link->say("@ERROR unknown choice");
  }
  void newPassword() override {
    if (!needsUsb()) return;
    wireless.newPassword();
    link->say("@DONE");
  }
};

static Host usbHost, airHost;
static Link usbLink(usbHost), airLink(airHost);
static AirPrint airPrint;

static bool anyLive() { return usbHost.liveOn || airHost.liveOn; }
static bool anyWatch() { return usbHost.watchOn || airHost.watchOn; }

static void readLinks() {
  static uint8_t in[1024];
  int n;
  while ((n = Serial.available()) > 0) {
    n = Serial.read(in, n < (int)sizeof in ? n : sizeof in);
    if (n <= 0) break;
    usbLink.feed(in, n, millis());
  }
  usbLink.tick(millis());

  if (wireless.restarted() || (airLink.receiving() && !wireless.connected())) airLink.reset();
  while ((n = wireless.read(in, sizeof in)) > 0) airLink.feed(in, n, millis());
  airLink.tick(millis());
}

// ---------- live readings for the PC or phone ----------

static void printNumber(Print &to, float v, int decimals) {
  if (isnan(v)) to.print("null");
  else to.printf("%.*f", decimals, v);
}

static void printCodes(Print &to, const bool *has) {
  bool first = true;
  for (int i = 0; i < 128; i++)
    if (has[i]) {
      to.printf("%s%d", first ? "" : ",", i);
      first = false;
    }
}

static void sendLive(Print &to) {
  to.printf("@LIVE {\"demo\":%s,\"values\":[", madeUp() ? "true" : "false");
  for (int i = 0; i < SOURCE_COUNT; i++) {
    if (i) to.print(',');
    printNumber(to, readings[i], 4);
  }
  to.print("],\"from\":[");
  for (int i = 0; i < SOURCE_COUNT; i++) to.printf("%s\"%s\"", i ? "," : "", ORIGIN_NAMES[origins[i]]);
  // By id and not by place, so that later sources can still be added to `values`.
  to.print("],\"custom\":[");
  for (int i = 0; i < setup_.customCount; i++) {
    to.printf("%s{\"id\":\"%s\",\"value\":", i ? "," : "", setup_.custom[i]);
    printNumber(to, readings[SOURCE_COUNT + i], 4);
    to.printf(",\"from\":\"%s\"}", ORIGIN_NAMES[origins[SOURCE_COUNT + i]]);
  }
  to.print("],\"volts\":[");
  for (int i = 0; i < ADC_INPUTS; i++) {
    if (i) to.print(',');
    printNumber(to, adcSmooth[i], 4);
  }
  bool has[128];
  xSemaphoreTake(carLock, portMAX_DELAY);
  const char *state = CAR_STATE_NAMES[car.status()];
  int kbps = car.kbps();
  uint32_t frames = car.received();
  bool connected = car.status() == CAR_CONNECTED;
  for (int i = 0; i < 128; i++) has[i] = connected && i % 32 && car.supports(i);
  KlineState line = kline.status();
  const char *language = KLINE_PROTOCOL_NAMES[kline.speaks()];
  int keys = kline.keyBytes();
  bool lineHas[128];
  for (int i = 0; i < 128; i++) lineHas[i] = line == KL_CONNECTED && i % 32 && kline.supports(i);
  xSemaphoreGive(carLock);
  to.printf("],\"can\":{\"state\":\"%s\",\"kbps\":%d,\"frames\":%u,\"pids\":[", state, kbps, (unsigned)frames);
  printCodes(to, has);
  to.printf("]},\"kline\":{\"state\":\"%s\",\"protocol\":\"%s\",\"keys\":\"%04X\",\"pids\":[", KLINE_STATE_NAMES[line], language, keys);
  printCodes(to, lineHas);
  to.print("]}}\n");
}

// Sends what changed on CAN and K-line, a limited number at a time so it cannot swamp the link.
static void sendWatched(Print &to) {
  static SeenMessage out[24];
  static int next = 0;
  static uint8_t answers[128][4], lengths[128];
  int n = 0;
  xSemaphoreTake(carLock, portMAX_DELAY);
  int count = car.seenCount();
  for (int i = 0; i < count && n < 24; i++) {
    if (next >= count) next = 0;
    SeenMessage &m = car.seenAt(next++);
    if (!m.fresh) continue;
    m.fresh = false;
    out[n++] = m;
  }
  for (int i = 0; i < 128; i++)
    if (!(lengths[i] = car.takePid(i, answers[i]))) lengths[i] = kline.takePid(i, answers[i]);
  static uint8_t groups[MAX_GROUP + 1][12], groupSizes[MAX_GROUP + 1];
  int module = kline.module();
  for (int i = 1; i <= MAX_GROUP; i++) groupSizes[i] = kline.takeGroup(i, groups[i]);
  xSemaphoreGive(carLock);
  for (int i = 0; i < n; i++) {
    to.printf("@MSG %X %c ", (unsigned)out[i].frame.id, out[i].frame.extended ? 'l' : 's');
    for (int k = 0; k < out[i].frame.len; k++) to.printf("%02X", out[i].frame.data[k]);
    to.printf(" %u\n", (unsigned)out[i].count);
  }
  for (int i = 0; i < 128; i++) {
    if (!lengths[i]) continue;
    to.printf("@PID %02X ", i);
    for (int k = 0; k < lengths[i]; k++) to.printf("%02X", answers[i][k]);
    to.print('\n');
  }
  for (int i = 1; i <= MAX_GROUP; i++) {
    if (!groupSizes[i]) continue;
    to.printf("@GROUP %02X %d ", module, i);
    for (int k = 0; k < groupSizes[i]; k++) to.printf("%02X", groups[i][k]);
    to.print('\n');
  }
}

void Host::report() {
  uint32_t now = millis();
  // The page repeats its request, so a lost connection ends the reports.
  if (liveOn && now - liveAt > 5000) live(false);
  if (watchOn && now - watchAt > 5000) watch(false);
  if (link->receiving()) return;
  if (liveOn && now - liveSent >= 150) {
    liveSent = now;
    sendLive(*out);
  } else if (watchOn && now - watchSent >= 150) {
    watchSent = now;
    sendWatched(*out);
  }
}

static void reportSpeed(float fps, float worstMs) {
  for (Host *h : {&usbHost, &airHost})
    if (!h->link->receiving()) h->out->printf("@FPS %.1f %.1f\n", fps, worstMs);
}

// ---------- main ----------

void setup() {
  usbHost.link = &usbLink;
  usbHost.out = &Serial;
  usbHost.usb = true;
  airHost.link = &airLink;
  airHost.out = &airPrint;
  esp_log_level_set("*", ESP_LOG_NONE);  // missing sensor chips would fill the link with errors
  Serial.setRxBufferSize(16384);
  Serial.setTxBufferSize(8192);  // so sending never delays a frame
  Serial.begin(SERIAL_BAUD);
  delay(300);
  if (!psramFound()) halt("no PSRAM. Set Tools > PSRAM > OPI PSRAM and upload again.");
  if (!store.begin()) halt("the face storage is missing. Upload the whole gauge folder again.");
  esp_err_t err = startPanel(16000000);
  if (err != ESP_OK) halt(esp_err_to_name(err));
  if (!startHardware()) halt("not enough memory for the sensor and CAN tasks");
  loadSetup();
  if (setupPrefs.getBytesLength("screen") == sizeof tuning) setupPrefs.getBytes("screen", &tuning, sizeof tuning);
  tuneScreen(tuning.edge, tuning.mhz, tuning.drive);
  setupPrefs.getString("name", gaugeName, sizeof gaugeName);
  int slot = store.chosen();
  if (slot >= 0) showSlot(slot);
  if (!wireless.begin(gaugeName)) halt("not enough memory for the wireless task");
  Serial.printf("Gauge %s ready%s\n", FIRMWARE_VERSION, faceData ? "" : ", no faces stored yet");
}

void loop() {
  readLinks();
  readSources();
  usbHost.report();
  airHost.report();
  wireless.flush();
  wireless.stayOn = !faceData;
  wireless.moving = !madeUp() && readings[0] > 5;

  static bool codeShown = false;
  if (wireless.showingCode()) {
    if (!codeShown)
      for (int k = 0; k < 2; k++) {
        int back = onScreen ^ 1;
        drawCode(fb[back], wireless.code());
        showBuffer(fb[back]);
      }
    codeShown = true;
    delay(10);
    return;
  }
  if (patternOn && millis() - patternAt > 5000) patternOn = false;
  static bool patternShown = false;
  if (patternOn) {
    if (!patternShown)
      for (int k = 0; k < 2; k++) {
        int back = onScreen ^ 1;
        drawRamps(fb[back]);
        showBuffer(fb[back]);
      }
    patternShown = true;
    codeShown = false;
    delay(10);
    return;
  }
  if (codeShown || patternShown) {
    codeShown = patternShown = false;
    if (faceData) redrawAll();
  }
  if (!faceData) {
    drawWaiting();
    return;
  }

  static uint32_t last = micros(), reported = millis(), frames = 0, worst = 0;
  uint32_t start = micros();
  float ms = (start - last) / 1000.0f;
  last = start;
  int back = onScreen ^ 1;
  drawer.update(readings, ms > 200 ? 200 : ms, nightMode);
  drawer.drawChanges(fb[back], back);
  uint32_t took = micros() - start;
  if (took > worst) worst = took;
  drawer.pace(took, 600 * 506 / tuning.mhz);  // 600 x 506 clock ticks a frame, borders included
  showBuffer(fb[back]);

  frames++;
  if (millis() - reported >= 5000) {
    reportSpeed(frames * 1000.0f / (millis() - reported), worst / 1000.0f);
    reported = millis();
    frames = worst = 0;
  }
}
