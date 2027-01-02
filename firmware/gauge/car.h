// Reads the car over CAN: standard OBD2 readings, and values picked out of the
// messages the car sends by itself. Uses no ESP32 code, so it can be tested on a PC.
//
// It never sends anything until it knows the bus is safe to talk on:
//   1. Listen silently for the car's own messages, at 500 and 250 kbit/s, or at every
//      common speed in listen mode.
//   2. If there is traffic it cannot understand, stay silent.
//   3. Otherwise ask the engine computer which readings it has. This is the
//      standard OBD2 way to connect, and only ever asks to read (service 01).
#pragma once
#include "obd.h"

struct CanFrame {
  uint32_t id;
  bool extended;
  uint8_t len;
  uint8_t data[8];
};

struct CanPort {
  virtual bool start(int kbps, bool listenOnly) = 0;
  virtual void stop() = 0;
  virtual bool send(const CanFrame &f) = 0;
  virtual uint32_t errors() = 0;  // since start
  virtual bool working() = 0;     // false after the bus was lost
};

enum CarState : uint8_t { CAR_OFF, CAR_SEARCHING, CAR_NO_ANSWER, CAR_UNKNOWN_BUS, CAR_LISTENING, CAR_CONNECTED, CAR_FAULT };
static const char *const CAR_STATE_NAMES[] = {"off", "searching", "no-answer", "unknown-bus", "listening", "connected", "fault"};

struct SeenMessage {
  CanFrame frame;
  uint32_t count;
  bool fresh;  // changed since it was last reported
};

static const int MAX_SEEN = 160;

class Car {
 public:
  explicit Car(CanPort &p) : port(p) {}

  void configure(const Setup &s, uint32_t now) {
    port.stop();
    mode = s.canMode;
    fixedRate = s.canKbps;
    signalCount = s.signalCount;
    memcpy(signals, s.signals, sizeof signals);
    obd.clearValues();
    for (Stamped &v : own) v = {NAN, 0, 0};
    for (bool &h : hasSignal) h = false;
    for (int i = 0; i < signalCount; i++) hasSignal[signals[i].source] = true;
    clearSeen();
    if (mode == CAN_OFF) state = CAR_OFF;
    else search(now);
  }

  // Which readings are worth asking for, one bit per source.
  void want(uint32_t sources) { obd.wanted = sources; }
  // While watching, also asks for every other reading the car has.
  void watch(bool on) { obd.watch(on); }

  CarState status() const { return state; }
  int kbps() const { return rate; }
  uint32_t received() const { return total; }
  bool supports(int pid) const { return obd.supports(pid); }

  // The newest value, or NAN. `fromSignal` says whether it came from the car's own messages.
  float value(int source, uint32_t now, bool &fromSignal) const {
    fromSignal = hasSignal[source];
    const Stamped &s = fromSignal ? own[source] : obd.value(source);
    return s.life && now - s.at <= s.life ? s.value : NAN;
  }

  int seenCount() const { return seen; }
  SeenMessage &seenAt(int i) { return messages[i]; }

  // The raw answer to a reading the car has. Returns its length, 0 if none is new.
  int takePid(int pid, uint8_t *out) { return obd.takePid(pid, out); }

  void receive(const CanFrame &f, uint32_t now) {
    total++;
    remember(f);
    for (int i = 0; i < signalCount; i++) {
      const CanSignal &s = signals[i];
      if (s.id == f.id && s.extended == f.extended && s.byte + s.bytes <= f.len) own[s.source] = {pick(s, f), now, s.timeoutMs};
    }
    if (canAsk && answerFrom(f)) answer(f, now);
  }

  void tick(uint32_t now) {
    if (state == CAR_OFF) return;
    if (!port.working()) {
      port.stop();
      canAsk = false;
      state = CAR_FAULT;
      phase = WAIT;
      since = now;
      working = false;
    }
    switch (phase) {
      case WAIT:
        if (now - since >= 3000) search(now);
        break;
      case HEAR:
        hear(now);
        break;
      case PROBE:
        probe(now);
        break;
      case TALK:
        talk(now);
        break;
      case ONLY_LISTEN:
        break;
    }
  }

 private:
  enum Phase : uint8_t { WAIT, HEAR, PROBE, TALK, ONLY_LISTEN };

  CanPort &port;
  CanMode mode = CAN_OFF;
  CarState state = CAR_OFF;
  Phase phase = WAIT;
  bool working = false, canAsk = false, rateKnown = false, strange = false;
  int fixedRate = 0, listenStep = 0;
  int rate = 0, attempt = 0, tries = 0, misses = 0;
  uint32_t since = 0, askedAt = 0, total = 0;

  CanSignal signals[MAX_SIGNALS];
  int signalCount = 0;
  bool hasSignal[SLOT_COUNT] = {};
  Stamped own[SLOT_COUNT];
  ObdReadings obd;

  bool extendedIds = false, ecuKnown = false;
  uint8_t ecu = 0;
  int asking = -1;

  SeenMessage messages[MAX_SEEN];
  int seen = 0;

  // ---------- connecting ----------

  void search(uint32_t now) {
    if (state != CAR_NO_ANSWER && state != CAR_FAULT && state != CAR_UNKNOWN_BUS) state = CAR_SEARCHING;
    strange = rateKnown = canAsk = false;
    listenStep = 0;
    begin(fixedRate ? fixedRate : CAN_SPEEDS[0], true, HEAR, now);
  }

  bool begin(int kbps, bool listenOnly, Phase next, uint32_t now) {
    port.stop();
    rate = kbps;
    total = 0;
    canAsk = false;
    since = now;
    working = port.start(kbps, listenOnly);
    phase = working ? next : WAIT;
    if (!working) state = CAR_FAULT;
    return working;
  }

  void hear(uint32_t now) {
    if (total >= 3) {
      if (mode == CAN_LISTEN) {
        phase = ONLY_LISTEN;
        state = CAR_LISTENING;
        return;
      }
      rateKnown = true;
      attempt = rate == 500 ? 0 : 2;
      if (rate != 500 && rate != 250) {
        // Not a speed OBD2 uses, so do not send there.
        phase = ONLY_LISTEN;
        state = CAR_LISTENING;
        return;
      }
      startProbe(now);
      return;
    }
    if (now - since < 700) return;
    if (port.errors() > 5) strange = true;
    int speeds = fixedRate ? 1 : mode == CAN_LISTEN ? CAN_SPEED_COUNT : 2;
    if (++listenStep < speeds) {
      begin(CAN_SPEEDS[listenStep], true, HEAR, now);
      return;
    }
    if (strange || mode == CAN_LISTEN) {
      port.stop();
      state = strange ? CAR_UNKNOWN_BUS : CAR_NO_ANSWER;
      phase = WAIT;
      since = now;
      return;
    }
    // A silent port is normal on newer cars, where nothing is sent until asked.
    attempt = 0;
    startProbe(now);
  }

  // Attempts: 500 kbit/s with short ids, then long ids, then the same at 250.
  void startProbe(uint32_t now) {
    if (fixedRate && !rateKnown) {
      rateKnown = true;
      rate = fixedRate;
      attempt = rate == 500 ? 0 : rate == 250 ? 2 : 4;
    }
    if (attempt >= 4 || (rateKnown && attempt / 2 != (rate == 500 ? 0 : 1))) {
      port.stop();
      state = CAR_NO_ANSWER;
      phase = WAIT;
      since = now;
      return;
    }
    if (!begin(attempt < 2 ? 500 : 250, false, PROBE, now)) return;
    extendedIds = attempt % 2;
    ecuKnown = false;
    obd.reset();
    tries = 0;
    canAsk = true;
    ask(0, now);
  }

  void probe(uint32_t now) {
    if (now - askedAt < 250) return;  // also leaves time for several computers to answer
    if (ecuKnown) {
      phase = TALK;
      state = CAR_CONNECTED;
      misses = 0;
      asking = -1;
      return;
    }
    if (++tries < 2) {
      ask(0, now);
      return;
    }
    attempt++;
    startProbe(now);
  }

  // ---------- asking ----------

  void ask(int pid, uint32_t now) {
    CanFrame f = {};
    f.extended = extendedIds;
    if (extendedIds) f.id = ecuKnown ? 0x18DA00F1u | (uint32_t)ecu << 8 : 0x18DB33F1u;
    else f.id = ecuKnown ? 0x7E0u + ecu : 0x7DFu;
    f.len = 8;
    f.data[0] = 2;
    f.data[1] = 1;  // service 01: read current data
    f.data[2] = pid;
    asking = pid;
    askedAt = now;
    obd.asked(pid, now);
    port.send(f);
  }

  bool answerFrom(const CanFrame &f) const {
    if (f.extended != extendedIds) return false;
    if (extendedIds) return (f.id & 0xFFFFFF00u) == 0x18DAF100u && (!ecuKnown || phase == PROBE || (f.id & 0xFF) == ecu);
    return f.id >= 0x7E8 && f.id <= 0x7EF && (!ecuKnown || phase == PROBE || f.id - 0x7E8 == ecu);
  }

  void answer(const CanFrame &f, uint32_t now) {
    int n = f.data[0];
    if (n < 3 || n > 7 || f.len < n + 1 || f.data[1] != 0x41) return;
    int pid = f.data[2], bytes = n - 2;
    const uint8_t *d = f.data + 3;
    if (pid > 127) return;

    if (pid % 0x20 == 0) {
      if (bytes < 4) return;
      if (phase == PROBE) {
        // Several computers can answer. Use the one that knows engine speed.
        bool hasRpm = d[1] >> 4 & 1;
        if (ecuKnown && !hasRpm) return;
        ecu = extendedIds ? f.id & 0xFF : f.id - 0x7E8;
        ecuKnown = true;
        obd.reset();
      }
      obd.range(pid, d);
    } else {
      obd.answer(pid, d, bytes, now);
    }
    if (pid == asking && phase == TALK) {
      asking = -1;
      misses = 0;
    }
  }

  void talk(uint32_t now) {
    if (asking >= 0) {
      if (now - askedAt < 150) return;
      asking = -1;
      if (++misses >= 12) {
        obd.clearValues();
        state = CAR_SEARCHING;
        search(now);
        return;
      }
    }
    int best = obd.next(now, hasSignal, misses > 3);
    if (best >= 0) ask(best, now);
    else if (now - askedAt > 1000) ask(0, now);  // nothing needed, so just check the car is still there
  }

  // ---------- the car's own messages ----------

  static float pick(const CanSignal &s, const CanFrame &f) {
    uint32_t v = 0;
    for (int i = 0; i < s.bytes; i++) v = v << 8 | f.data[s.little ? s.byte + s.bytes - 1 - i : s.byte + i];
    int spare = 32 - s.bits;
    v = v >> s.shift << spare >> spare;
    double raw = s.isSigned ? (double)((int32_t)(v << spare) >> spare) : (double)v;
    return (float)(raw * s.scale + s.offset);
  }

  void clearSeen() { seen = 0; }

  void remember(const CanFrame &f) {
    for (int i = 0; i < seen; i++) {
      SeenMessage &m = messages[i];
      if (m.frame.id != f.id || m.frame.extended != f.extended) continue;
      m.count++;
      m.frame = f;
      m.fresh = true;
      return;
    }
    if (seen < MAX_SEEN) messages[seen++] = {f, 1, true};
  }
};
