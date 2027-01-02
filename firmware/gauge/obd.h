// The standard OBD2 readings (service 01), whichever wire they come over: what each code
// means, which ones the car has, and what to ask next. Used by car.h (CAN) and kline.h.
// Uses no ESP32 code, so it can be tested on a PC.
#pragma once
#include "setup.h"

struct Stamped {
  float value;
  uint32_t at, life;  // life 0 means no value
};

class ObdReadings {
 public:
  uint32_t wanted = 0;  // one bit per source
  bool watching = false;

  // Forgets the car.
  void reset() {
    memset(supported, 0, sizeof supported);
    memset(lastAsked, 0, sizeof lastAsked);
    nextRange = -1;
    outsideAir = 101.325f;
  }
  void clearValues() {
    for (Stamped &v : values) v = {NAN, 0, 0};
  }
  void watch(bool on) {
    if (on && !watching) memset(pidLength, 0, sizeof pidLength);
    watching = on;
  }

  bool supports(int pid) const { return pid > 0 && pid < 128 && (supported[pid / 8] >> (pid % 8) & 1); }
  const Stamped &value(int source) const { return values[source]; }

  // The raw answer to a reading the car has. Returns its length, 0 if none is new.
  int takePid(int pid, uint8_t *out) {
    int n = pidLength[pid];
    memcpy(out, pidData[pid], n);
    pidLength[pid] = 0;
    return n;
  }

  // The answer to 0x00, 0x20, 0x40 or 0x60: which of the next 32 readings the car has.
  void range(int pid, const uint8_t *d) {
    for (int i = 0; i < 32; i++) {
      int p = pid + 1 + i;
      if (p < 128 && (d[i / 8] >> (7 - i % 8) & 1)) supported[p / 8] |= 1 << (p % 8);
    }
    nextRange = pid < 0x60 && supports(pid + 0x20) ? pid + 0x20 : -1;
  }
  void answer(int pid, const uint8_t *d, int bytes, uint32_t now, uint32_t fastLife = 1500) {
    pidLength[pid] = bytes > 4 ? 4 : bytes;
    memcpy(pidData[pid], d, pidLength[pid]);
    float v = decode(pid, d, bytes);
    if (isnan(v)) return;
    if (pid == 0x33) {
      if (v > 50 && v < 120) outsideAir = v;
      return;
    }
    for (int s = 0; s < SOURCE_COUNT; s++)
      if (pidFor(s) == pid) values[s] = {s == 3 ? v - outsideAir : v, now, slow(pid) ? 6000u : fastLife};
  }

  // The reading to ask for now, or -1. `skip` marks sources that come from elsewhere.
  int next(uint32_t now, const bool *skip, bool giveUpRange) {
    if (nextRange > 0) {
      int pid = nextRange;
      if (giveUpRange) nextRange = -1;
      return pid;
    }
    turn++;
    // Slow readings first when due, then whichever fast one has waited longest.
    int best = -1;
    uint32_t longest = 0;
    for (int s = 0; s <= SOURCE_COUNT; s++) {
      int pid = s < SOURCE_COUNT ? pidFor(s) : (supports(0x33) ? 0x33 : -1);
      bool useful = s < SOURCE_COUNT ? (wanted >> s & 1) && !skip[s] : (wanted >> 3 & 1);
      if (pid < 0 || !useful) continue;
      uint32_t age = now - lastAsked[pid];
      if (slow(pid)) {
        if (age < 1500 && lastAsked[pid]) continue;
        age += 100000;
      }
      if (best < 0 || age > longest) {
        best = pid;
        longest = age;
      }
    }
    if (watching && (best < 0 || turn % 3 == 0)) {
      for (int i = 0; i < 127; i++) {
        watchPid = watchPid % 127 + 1;
        if (watchPid % 0x20 && supports(watchPid)) return watchPid;
      }
    }
    return best;
  }
  void asked(int pid, uint32_t now) { lastAsked[pid] = now; }

  // How many bytes a reading has, or 100 if that is not known here.
  static int length(int pid) {
    if (pid % 0x20 == 0 || (pid >= 0x24 && pid <= 0x2B) || (pid >= 0x34 && pid <= 0x3B)) return 4;
    if (pid == 0x0C || pid == 0x10 || pid == 0x42) return 2;
    if ((pid >= 0x04 && pid <= 0x11) || pid == 0x2F || pid == 0x33 || pid == 0x46 || pid == 0x5C) return 1;
    return 100;
  }

  static float decode(int pid, const uint8_t *d, int n) {
    float two = n >= 2 ? d[0] * 256.0f + d[1] : NAN;
    if (pid == 0x05 || pid == 0x0F || pid == 0x5C) return d[0] - 40.0f;                // coolant, intake air, oil, C
    if (pid == 0x0A) return d[0] * 3.0f;                                              // fuel pressure, kPa
    if (pid == 0x0B || pid == 0x0D || pid == 0x33) return d[0];                       // manifold kPa, km/h, outside air kPa
    if (pid == 0x0C) return two / 4;                                                  // rpm
    if ((pid >= 0x24 && pid <= 0x2B) || (pid >= 0x34 && pid <= 0x3B)) return two / 32768;  // measured lambda
    if (pid == 0x2F) return d[0] * 100.0f / 255;                                      // fuel level, percent
    if (pid == 0x42) return two / 1000;                                               // volts
    return NAN;
  }

 private:
  Stamped values[SLOT_COUNT] = {};  // nothing in OBD2 gives an owner's own reading
  uint8_t supported[16] = {};
  int nextRange = -1, watchPid = 0;
  uint32_t turn = 0;
  float outsideAir = 101.325f;
  uint32_t lastAsked[128] = {};
  uint8_t pidData[128][4] = {}, pidLength[128] = {};

  // Which standard reading gives a source, or -1. Same order as SOURCE_NAMES.
  int pidFor(int source) const {
    static const int PIDS[SOURCE_COUNT] = {0x0D, 0x0C, 0x05, 0x0B, 0, 0x0A, -1, 0x42, 0x2F, 0x5C, 0x0F};
    int pid = PIDS[source];
    if (pid == 0) {  // lambda, from the sensor before the catalyst
      if (supports(0x24)) return 0x24;
      return supports(0x34) ? 0x34 : -1;
    }
    return supports(pid) ? pid : -1;
  }

  static bool slow(int pid) { return pid == 0x05 || pid == 0x42 || pid == 0x33 || pid == 0x2F || pid == 0x5C || pid == 0x0F; }
};
