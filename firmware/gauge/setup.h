// The car setup: which sensor is on which input, and what to read from CAN.
// It belongs to the car, not to a face. The JSON is described in README.md.
// Uses no ESP32 code, so it can be tested on a PC.
#pragma once
#include "face.h"

static const int ADC_CHIPS = 3, ADC_PINS = 4, ADC_INPUTS = ADC_CHIPS * ADC_PINS;
static const int MAX_POINTS = 16, MAX_SIGNALS = 12;
static const uint32_t MAX_SETUP_BYTES = 3900;
static const int SOURCE_SUPPLY = SLOT_COUNT;  // the sensors' 5 V supply, used for correction only

struct SensorInput {
  int input;    // chip * 4 + pin
  int source;   // index in SOURCE_NAMES, SOURCE_COUNT + index in Setup::custom, or SOURCE_SUPPLY
  float divider;  // sensor volts = ADC volts * divider
  int points;
  float volts[MAX_POINTS], value[MAX_POINTS];  // rising volts
  float zero;      // taken off the value: the reading at rest
  float minVolts, maxVolts;  // outside this there is no data
  float smoothMs;
  bool ratiometric;  // output scales with the 5 V supply
};

// A value picked out of a message the car sends by itself.
struct CanSignal {
  int source;
  uint32_t id;
  bool extended;
  int byte, bytes;
  int shift, bits;  // which bits of those bytes, counted from the lowest
  bool little, isSigned;
  float scale, offset;
  uint32_t timeoutMs;
};

// Network speeds in kbit/s, in the order to try them. 83 and 33 are 83.3 and 33.3.
static const int CAN_SPEEDS[] = {500, 250, 125, 100, 1000, 83, 50, 33};
static const int CAN_SPEED_COUNT = 8;

enum CanMode : uint8_t { CAN_OFF, CAN_LISTEN, CAN_OBD };

enum KlineMode : uint8_t { KLINE_OFF, KLINE_OBD, KLINE_VW };

// K-line has pins of its own on the custom board. On the dev board those are the UART
// port, so unless the gauge talks over the ESP32's own USB, K-line borrows the CAN pins.
#if defined(ARDUINO_USB_CDC_ON_BOOT) && ARDUINO_USB_CDC_ON_BOOT
static const bool KLINE_HAS_PINS = true;
#else
static const bool KLINE_HAS_PINS = false;
#endif

// A value from a group of a VW module, read over K-line.
struct VwValue {
  int source, group, field;  // field 1 to 4
  float scale, offset;
};

struct Setup {
  bool demo;  // made-up readings
  SensorInput inputs[ADC_INPUTS];
  int inputCount;
  CanMode canMode;
  int canKbps;  // 0 to find it
  CanSignal signals[MAX_SIGNALS];
  int signalCount;
  KlineMode klineMode;
  bool klineOwnPins;
  int klineAddress;  // which VW module
  VwValue vwValues[MAX_SIGNALS];
  int vwValueCount;
  char custom[MAX_CUSTOM][CUSTOM_ID];  // the owner's own readings, in the order the setup names them
  int customCount;
};

static int sourceIndex(const char *name) {
  for (int i = 0; i < SOURCE_COUNT; i++)
    if (!strcmp(name, SOURCE_NAMES[i])) return i;
  return -1;
}

class SetupReader {
 public:
  // Returns null if the setup is good, or a message saying what is wrong.
  const char *read(const char *text, size_t size, Setup &out) {
    error[0] = 0;
    out = {};
    cJSON *root = cJSON_ParseWithLength(text, size);
    if (!root) return "the setup is not valid JSON";
    if (num(root, "version", 1, 1000) != 1) fail("the setup needs newer gauge firmware");
    out.demo = flag(root, "demo");
    const cJSON *o;
    cJSON_ArrayForEach(o, get(root, "inputs")) {
      if (out.inputCount >= ADC_INPUTS) {
        fail("too many inputs");
        break;
      }
      input(o, out);
    }
    const cJSON *can = get(root, "can");
    const cJSON *mode = get(can, "mode");
    const char *m = cJSON_IsString(mode) ? mode->valuestring : "off";
    if (!strcmp(m, "listen")) out.canMode = CAN_LISTEN;
    else if (!strcmp(m, "obd")) out.canMode = CAN_OBD;
    else if (strcmp(m, "off")) fail("unknown CAN mode", m);
    out.canKbps = (int)num(can, "kbps", 0, 1000, 0);
    bool known = !out.canKbps;
    for (int k : CAN_SPEEDS) known |= k == out.canKbps;
    if (!known) fail("unknown CAN speed");
    cJSON_ArrayForEach(o, get(can, "signals")) {
      if (out.signalCount >= MAX_SIGNALS) {
        fail("too many CAN values");
        break;
      }
      signal(o, out.signals[out.signalCount++], out);
    }
    kline(get(root, "kline"), out);
    cJSON_Delete(root);
    return error[0] ? error : nullptr;
  }

 private:
  char error[96];

  void fail(const char *what, const char *detail = "") {
    if (!error[0]) snprintf(error, sizeof error, "%s%s%.40s", what, detail[0] ? ": " : "", detail);
  }
  static const cJSON *get(const cJSON *o, const char *key) { return cJSON_GetObjectItemCaseSensitive(o, key); }
  static bool flag(const cJSON *o, const char *key) { return cJSON_IsTrue(get(o, key)); }

  double num(const cJSON *o, const char *key, double lo, double hi) {
    const cJSON *v = get(o, key);
    if (!cJSON_IsNumber(v) || !(v->valuedouble >= lo && v->valuedouble <= hi)) {
      fail("missing or wrong number", key);
      return lo;
    }
    return v->valuedouble;
  }
  double num(const cJSON *o, const char *key, double lo, double hi, double ifMissing) {
    return get(o, key) ? num(o, key, lo, hi) : ifMissing;
  }

  int source(const cJSON *o, bool allowSupply, Setup &out) {
    const cJSON *v = get(o, "source");
    const char *name = cJSON_IsString(v) ? v->valuestring : "";
    if (allowSupply && !strcmp(name, "supply")) return SOURCE_SUPPLY;
    if (isCustomId(name)) {
      int c = 0;
      while (c < out.customCount && strcmp(out.custom[c], name)) c++;
      if (c == MAX_CUSTOM) {
        fail("too many readings of your own");
        return 0;
      }
      if (c == out.customCount) strcpy(out.custom[out.customCount++], name);
      return SOURCE_COUNT + c;
    }
    int i = sourceIndex(name);
    if (i < 0) fail("unknown source", name);
    return i < 0 ? 0 : i;
  }

  void input(const cJSON *o, Setup &out) {
    SensorInput &s = out.inputs[out.inputCount];
    s.input = (int)num(o, "chip", 0, ADC_CHIPS - 1) * ADC_PINS + (int)num(o, "pin", 0, ADC_PINS - 1);
    s.source = source(o, true, out);
    for (int i = 0; i < out.inputCount; i++) {
      if (out.inputs[i].input == s.input) fail("two sensors use the same input");
      if (out.inputs[i].source == s.source) fail("two sensors give the same reading");
    }
    s.divider = num(o, "divider", 1, 100);
    s.zero = num(o, "zero", -1e6, 1e6, 0);
    s.minVolts = num(o, "minVolts", -1, 100);
    s.maxVolts = num(o, "maxVolts", -1, 100);
    if (s.maxVolts <= s.minVolts) fail("maxVolts must be above minVolts");
    s.smoothMs = num(o, "smoothMs", 0, 5000, 50);
    s.ratiometric = flag(o, "ratiometric");
    const cJSON *p;
    cJSON_ArrayForEach(p, get(o, "points")) {
      const cJSON *v = cJSON_GetArrayItem(p, 0), *x = cJSON_GetArrayItem(p, 1);
      if (s.points >= MAX_POINTS || !cJSON_IsNumber(v) || !cJSON_IsNumber(x) || fabs(v->valuedouble) > 1000 ||
          fabs(x->valuedouble) > 1e6) {
        fail("wrong points");
        return;
      }
      s.volts[s.points] = v->valuedouble;
      s.value[s.points] = x->valuedouble;
      if (s.points && s.volts[s.points] < s.volts[s.points - 1] + 0.001f) fail("the points must have rising volts");
      s.points++;
    }
    if (s.points < 2) fail("a sensor needs at least two points");
    out.inputCount++;
  }

  void kline(const cJSON *k, Setup &out) {
    const cJSON *mode = get(k, "mode"), *pins = get(k, "pins"), *o;
    const char *m = cJSON_IsString(mode) ? mode->valuestring : "off";
    if (!strcmp(m, "obd")) out.klineMode = KLINE_OBD;
    else if (!strcmp(m, "vw")) out.klineMode = KLINE_VW;
    else if (strcmp(m, "off")) fail("unknown K-line mode", m);
    out.klineOwnPins = KLINE_HAS_PINS;
    if (cJSON_IsString(pins)) {
      out.klineOwnPins = !strcmp(pins->valuestring, "own");
      if (!out.klineOwnPins && strcmp(pins->valuestring, "can")) fail("unknown K-line pins", pins->valuestring);
      if (out.klineOwnPins && !KLINE_HAS_PINS) fail("K-line's own pins are used by the USB port on this board");
    }
    if (out.klineMode != KLINE_OFF && out.canMode != CAN_OFF && !out.klineOwnPins) fail("CAN and K-line share pins on this board, so turn one off");
    out.klineAddress = (int)num(k, "address", 1, 127, 0x17);
    cJSON_ArrayForEach(o, get(k, "values")) {
      if (out.vwValueCount >= MAX_SIGNALS) {
        fail("too many K-line values");
        break;
      }
      VwValue &v = out.vwValues[out.vwValueCount++];
      v.source = source(o, false, out);
      v.group = (int)num(o, "group", 1, 60);
      v.field = (int)num(o, "field", 1, 4);
      v.scale = num(o, "scale", -1e6, 1e6, 1);
      v.offset = num(o, "offset", -1e6, 1e6, 0);
    }
  }

  void signal(const cJSON *o, CanSignal &s, Setup &out) {
    s.source = source(o, false, out);
    s.extended = flag(o, "extended");
    s.id = (uint32_t)num(o, "id", 0, s.extended ? 0x1FFFFFFF : 0x7FF);
    s.byte = (int)num(o, "byte", 0, 7);
    s.bytes = (int)num(o, "bytes", 1, 4);
    if (s.byte + s.bytes > 8) fail("the CAN value is outside the message");
    s.shift = (int)num(o, "shift", 0, 31, 0);
    s.bits = (int)num(o, "bits", 1, 32, 8 * s.bytes - s.shift > 0 ? 8 * s.bytes - s.shift : 1);
    if (s.shift + s.bits > 8 * s.bytes) fail("the bits are outside the CAN value");
    s.little = flag(o, "little");
    s.isSigned = flag(o, "signed");
    s.scale = num(o, "scale", -1e6, 1e6);
    s.offset = num(o, "offset", -1e6, 1e6, 0);
    s.timeoutMs = (uint32_t)num(o, "timeoutMs", 50, 60000, 1000);
  }
};

// ---------- turning a voltage into a reading ----------

// `volts` is at the sensor. `supply` is the measured 5 V supply, or NAN if unknown.
// Returns NAN when the sensor cannot be trusted.
static float sensorValue(const SensorInput &s, float volts, float supply) {
  if (isnan(volts) || volts < s.minVolts || volts > s.maxVolts) return NAN;
  if (s.ratiometric && !isnan(supply)) {
    if (supply < 4 || supply > 6) return NAN;
    volts *= 5 / supply;
  }
  int i = 1;
  while (i < s.points - 1 && volts > s.volts[i]) i++;
  float t = (volts - s.volts[i - 1]) / (s.volts[i] - s.volts[i - 1]);
  return s.value[i - 1] + t * (s.value[i] - s.value[i - 1]) - s.zero;
}

// Fills `out` (SLOT_COUNT of them) from the ADC voltages. Sources without a sensor stay as they are.
static void sensorValues(const Setup &setup, const float *adcVolts, float *out, bool *hasSensor) {
  float supply = NAN;
  for (int i = 0; i < setup.inputCount; i++) {
    const SensorInput &s = setup.inputs[i];
    if (s.source == SOURCE_SUPPLY) supply = sensorValue(s, adcVolts[s.input] * s.divider, NAN);
  }
  for (int i = 0; i < setup.inputCount; i++) {
    const SensorInput &s = setup.inputs[i];
    if (s.source == SOURCE_SUPPLY) continue;
    out[s.source] = sensorValue(s, adcVolts[s.input] * s.divider, supply);
    hasSensor[s.source] = true;
  }
}

// Gives each channel of the face that shows an owner's own reading its value. `readings`
// has READING_COUNT places. One the car setup does not have is no data, never another reading.
static void customForFace(const Setup &setup, const Face *face, float *readings) {
  for (int i = FACE_SLOT; i < READING_COUNT; i++) readings[i] = NAN;
  for (int i = 0; face && i < face->channelCount; i++) {
    if (!face->channels[i].custom[0]) continue;
    for (int c = 0; c < setup.customCount; c++)
      if (!strcmp(face->channels[i].custom, setup.custom[c])) readings[FACE_SLOT + i] = readings[SOURCE_COUNT + c];
  }
}
