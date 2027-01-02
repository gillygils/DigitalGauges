// Reads older cars over K-line, the single wire on OBD2 pin 7. Uses no ESP32 code, so it
// can be tested on a PC. Two languages:
//   Standard OBD2 (ISO 9141-2 and ISO 14230, called KWP2000), for any car with K-line.
//   KWP1281, VW's own, for values a module such as the instrument cluster shows a VW
//   diagnostic tool.
//
// It only ever asks to read:
//   OBD2     service 01 (current data), and 81 (start talking) where KWP2000 needs it
//   KWP1281  09 (acknowledge) and 29 (read a group)
// It never logs in, codes, adapts or clears anything. On many VWs the cluster is also
// the immobilizer.
//
// The gauge hears everything it sends, as it is one wire. That echo shows whether the chip
// works and whether anyone else is talking. It starts only on a wire that has been quiet,
// because a scan tool and the gauge cannot share it.
#pragma once
#include "obd.h"

struct KlinePort {
  virtual bool start(bool ownPins) = 0;
  virtual void stop() = 0;
  virtual void baud(int bps) = 0;
  virtual void drive(bool high) = 0;    // holds the wire by hand, for the slow start
  virtual void pulseLow(int ms) = 0;    // low now, and high again after exactly this long
  virtual void send(uint8_t b) = 0;
  virtual int read() = 0;               // -1 if nothing has arrived
  virtual bool high() = 0;
};

enum KlineState : uint8_t { KL_OFF, KL_SEARCHING, KL_NO_ANSWER, KL_BUSY, KL_LINE_LOW, KL_NO_ECHO, KL_OTHER, KL_CONNECTED, KL_FAULT };
static const char *const KLINE_STATE_NAMES[] = {"off", "searching", "no-answer", "busy", "line-low", "no-echo", "other-protocol", "connected", "fault"};
enum KlineProtocol : uint8_t { KP_NONE, KP_ISO9141, KP_KWP_SLOW, KP_KWP_FAST, KP_KWP1281 };
static const char *const KLINE_PROTOCOL_NAMES[] = {"", "iso9141", "kwp2000-slow", "kwp2000-fast", "kwp1281"};

static const int MAX_GROUP = 60;  // groups looked through while someone watches

// One value of a VW group: what kind it is, and two bytes. NAN for kinds that are not a
// number or not known here; gauge_tool.html shows their raw bytes.
static float vwValue(uint8_t kind, uint8_t a, uint8_t b) {
  float x = a, y = b;
  switch (kind) {
    case 1: return 0.2f * x * y;             // rpm
    case 2: return 0.002f * x * y;           // percent
    case 5: return 0.1f * x * (y - 100);     // C
    case 6: return 0.001f * x * y;           // V
    case 7: return 0.01f * x * y;            // km/h
    case 18: return 0.04f * x * y;           // mbar
    case 19: return 0.01f * x * y;           // litres
    case 21: return 0.001f * x * y;          // V
    case 64: return x + y;                   // ohm
  }
  return NAN;
}

class Kline {
 public:
  explicit Kline(KlinePort &p) : port(p) {}

  void stop() {
    port.stop();
    state = KL_OFF;
    protocol = KP_NONE;
  }

  // Call stop() first if CAN is to take over the pins.
  void configure(const Setup &s, uint32_t now) {
    stop();
    mode = s.klineMode;
    ownPins = s.klineOwnPins;
    address = s.klineAddress;
    valueCount = s.vwValueCount;
    memcpy(wantedValues, s.vwValues, sizeof wantedValues);
    obd.reset();
    obd.clearValues();
    for (Stamped &v : own) v = {NAN, 0, 0};
    for (GroupAnswer &g : groups) g = {};
    method = failures = 0;
    keys = 0;
    if (mode == KLINE_OFF) return;
    state = KL_SEARCHING;
    if (port.start(ownPins)) listen(now, 1500);
    else rest(KL_FAULT, now);
  }

  void want(uint32_t sources) { obd.wanted = sources; }
  void watch(bool on) {
    if (on && !obd.watching)
      for (GroupAnswer &g : groups) g.fresh = false;
    obd.watch(on);
  }

  KlineState status() const { return state; }
  KlineProtocol speaks() const { return protocol; }
  int keyBytes() const { return keys; }  // what the car introduced itself with
  int module() const { return address; }
  bool supports(int pid) const { return mode == KLINE_OBD && obd.supports(pid); }
  int takePid(int pid, uint8_t *out) { return obd.takePid(pid, out); }
  // The raw answer to a VW group. Returns its length, 0 if none is new.
  int takeGroup(int group, uint8_t *out) {
    GroupAnswer &g = groups[group];
    if (!g.fresh) return 0;
    g.fresh = false;
    memcpy(out, g.data, g.size);
    return g.size;
  }

  float value(int source, uint32_t now) const {
    const Stamped &s = mode == KLINE_VW ? own[source] : obd.value(source);
    return s.life && now - s.at <= s.life ? s.value : NAN;
  }

  void tick(uint32_t now) {
    if (state == KL_OFF) return;
    for (int b; phase != REST && (b = port.read()) >= 0;) heard((uint8_t)b, now);
    if (echoes && now - sentAt > 25) return rest(KL_NO_ECHO, now);
    switch (phase) {
      case REST:
        if (now - since < restMs) return;
        if (!port.start(ownPins)) return rest(KL_FAULT, now);
        listen(now, 1500);
        break;
      case QUIET: quiet(now); break;
      case SLOW_START: slowStart(now); break;
      case KEYS:
        if (now - since > (got ? 150u : 600u)) nextMethod(now);
        break;
      case KEY_REPLY:
        if (now - since < 30) break;
        put(~keys & 0xFF, now);
        since = now;
        got = 0;
        phase = protocol == KP_KWP1281 ? VW : KEY_END;
        if (phase == VW) startVw(now);
        break;
      case KEY_END:  // the car ends with its address inverted
        if (got || now - since > 150) startProbe(now);
        break;
      case FAST_START:
        if (!started) {
          if (now - since < 50) break;
          started = true;
          static const uint8_t HELLO[] = {0xC1, 0x33, 0xF1, 0x81};
          message(HELLO, 4);
        }
        pump(now);
        if (!sending() && now - lastByte > 250) nextMethod(now);
        break;
      case PROBE:
      case TALK:
        pump(now);
        endOfFrame(now);
        if (phase == PROBE) probe(now);
        else if (phase == TALK) talk(now);
        break;
      case VW: vwTick(now); break;
    }
  }

 private:
  enum Phase : uint8_t { REST, QUIET, SLOW_START, KEYS, KEY_REPLY, KEY_END, FAST_START, PROBE, TALK, VW };
  struct GroupAnswer {
    uint8_t data[12], size;
    bool fresh, missing;
  };

  KlinePort &port;
  ObdReadings obd;
  KlineMode mode = KLINE_OFF;
  KlineState state = KL_OFF;
  KlineProtocol protocol = KP_NONE;
  Phase phase = REST;
  bool ownPins = false, started = false, heardOthers = false;
  int address = 0, method = 0, tried = 0, failures = 0, keys = 0, got = 0, bit = 0, strays = 0;
  uint32_t since = 0, restMs = 0, quietMs = 0, lowSince = 0, sentAt = 0, lastByte = 0;
  uint8_t echo = 0;
  bool echoes = false;  // waiting to hear our own byte

  Stamped own[SLOT_COUNT] = {};
  VwValue wantedValues[MAX_SIGNALS];
  int valueCount = 0;
  GroupAnswer groups[MAX_GROUP + 1] = {};

  // ---------- starting ----------

  void rest(KlineState why, uint32_t now) {
    port.stop();
    state = why;
    protocol = KP_NONE;
    echoes = false;
    obd.clearValues();
    // With the ignition off nobody answers, so do not keep knocking.
    restMs = ++failures > 5 ? 10000 : 3000;
    since = now;
    tried = 0;
    phase = REST;
  }

  void listen(uint32_t now, uint32_t ms) {
    phase = QUIET;
    quietMs = ms;
    since = lowSince = now;
    echoes = heardOthers = false;
    strays = 0;
    outSize = outAt = frameSize = 0;
  }

  void quiet(uint32_t now) {
    if (port.high()) lowSince = now;
    else since = now;
    if (now - lowSince > 1000) return rest(KL_LINE_LOW, now);
    if (now - since < (heardOthers ? 6000 : quietMs)) return;
    got = 0;
    keys = 0;
    started = false;
    since = now;
    if (mode == KLINE_VW || method == 0) {
      port.baud(mode == KLINE_VW && method ? 9600 : 10400);
      bit = -1;
      phase = SLOW_START;
    } else {
      port.baud(10400);
      port.pulseLow(25);
      lastByte = now;
      phase = FAST_START;
    }
  }

  // The next way of saying hello. OBD2: slow, then fast. VW: 10400 baud, then 9600.
  void nextMethod(uint32_t now) {
    method ^= 1;
    if (++tried >= 2) {
      rest(KL_NO_ANSWER, now);
      return;
    }
    listen(now, 1000);
  }

  // Sends one address byte at 5 bits a second: a low start bit, 8 bits, a high stop bit.
  void slowStart(uint32_t now) {
    uint8_t a = 0x33;
    if (mode == KLINE_VW) a = address | (__builtin_parity(address) ? 0 : 0x80);  // 7 bits and odd parity
    uint32_t at = now - since;
    int n = at / 200;
    bool level = n == 0 ? false : n <= 8 ? a >> (n - 1) & 1 : true;
    if (n != bit && n <= 9) {
      bit = n;
      port.drive(level);
    } else if (at % 200 >= 100 && at % 200 < 190 && port.high() != level) {
      port.drive(true);
      return rest(level ? KL_BUSY : KL_NO_ECHO, now);
    }
    if (at < 1900) return;
    // Our own slow bits arrived as nonsense bytes, which heard() ignores in this phase.
    since = now;
    phase = KEYS;
  }

  // ---------- bytes ----------

  void put(uint8_t b, uint32_t now) {
    echo = b;
    echoes = true;
    sentAt = lastByte = now;
    port.send(b);
  }

  void heard(uint8_t b, uint32_t now) {
    if (phase == SLOW_START || (phase == FAST_START && !started)) return;
    lastByte = now;
    if (phase == QUIET) {
      // After an attempt of our own these can be leftovers. Otherwise someone else is
      // talking, unless it is only a stray byte or two.
      since = now;
      if (quietMs == 1500 && ++strays == 3) {
        heardOthers = true;
        state = KL_BUSY;
      }
      return;
    }
    if (echoes) {
      echoes = false;
      if (b != echo) rest(KL_BUSY, now);
      return;
    }
    switch (phase) {
      case KEYS: key(b, now); break;
      case KEY_END: got++; break;
      case VW: vwByte(b, now); break;
      case FAST_START:
      case PROBE:
      case TALK:
        if (frameSize < (int)sizeof frame) frame[frameSize++] = b;
        endOfFrame(now);
        break;
      default: break;
    }
  }

  void key(uint8_t b, uint32_t now) {
    since = now;
    if (got++ == 0) {
      if (b != 0x55) nextMethod(now);  // wrong speed
      return;
    }
    keys = keys << 8 | b;
    if (got < 3) return;
    int k1 = keys >> 8, k2 = keys & 0xFF;
    if (mode == KLINE_VW) protocol = k1 == 0x01 && k2 == 0x8A ? KP_KWP1281 : KP_NONE;
    else protocol = k2 == 0x8F ? KP_KWP_SLOW : k1 == k2 && (k1 == 0x08 || k1 == 0x94) ? KP_ISO9141 : KP_NONE;
    if (protocol == KP_NONE) return rest(KL_OTHER, now);  // it answered, in a language this does not speak
    phase = KEY_REPLY;
  }

  // ---------- OBD2 messages ----------

  uint8_t out[12], frame[24];
  int outSize = 0, outAt = 0, frameSize = 0;
  bool ecuKnown = false;
  uint8_t ecu = 0;
  int asking = -1, tries = 0, misses = 0;
  uint32_t askedAt = 0;

  bool kwp() const { return protocol == KP_KWP_SLOW || protocol == KP_KWP_FAST; }
  bool sending() const { return outAt < outSize || echoes; }

  // Queues a message, adding its checksum.
  void message(const uint8_t *d, int n) {
    uint8_t sum = 0;
    for (int i = 0; i < n; i++) sum += out[i] = d[i];
    out[n] = sum;
    outSize = n + 1;
    outAt = frameSize = 0;
  }
  // The car needs 5 to 20 ms between our bytes.
  void pump(uint32_t now) {
    if (outAt < outSize && !echoes && (outAt == 0 || now - sentAt >= 7)) put(out[outAt++], now);
  }

  void ask(int pid, uint32_t now) {
    const uint8_t iso[] = {0x68, 0x6A, 0xF1, 0x01, (uint8_t)pid}, k[] = {0xC2, 0x33, 0xF1, 0x01, (uint8_t)pid};
    message(kwp() ? k : iso, 5);
    asking = pid;
    askedAt = now;
    obd.asked(pid, now);
  }

  // KWP2000 messages say how long they are. ISO 9141-2 ones end with a silence, as the car
  // leaves up to 20 ms between bytes and at least 25 ms between messages.
  void endOfFrame(uint32_t now) {
    if (!frameSize) return;
    bool sized = (frame[0] & 0xC0) == 0x80 || (frame[0] & 0xC0) == 0xC0;
    if (phase == FAST_START || kwp()) {
      if (!sized) {
        if (now - lastByte > 22) frameSize = 0;
        return;
      }
      int n = frame[0] & 0x3F, head = 3;
      if (!n) {
        if (frameSize < 4) return;
        n = frame[3];
        head = 4;
      }
      if (frameSize >= head + n + 1) gotFrame(head, n, now);
      else if (now - lastByte > 40) frameSize = 0;
    } else if (frameSize > 5 && frame[3] == 0x41 && frameSize == 6 + ObdReadings::length(frame[4])) {
      gotFrame(3, frameSize - 4, now);
    } else if (now - lastByte >= 23) {
      if (frameSize > 4) gotFrame(3, frameSize - 4, now);
      frameSize = 0;
    }
  }

  void gotFrame(int head, int n, uint32_t now) {
    int size = head + n + 1;
    frameSize = 0;
    if (size > (int)sizeof frame) return;
    uint8_t sum = 0;
    for (int i = 0; i < size - 1; i++) sum += frame[i];
    if (sum != frame[size - 1]) return;
    uint8_t from = frame[2];
    const uint8_t *d = frame + head;
    if (phase == FAST_START) {
      if (d[0] != 0xC1 || n < 3) return;
      keys = d[1] << 8 | d[2];
      protocol = KP_KWP_FAST;
      startProbe(now);
      return;
    }
    if (kwp() ? frame[1] != 0xF1 : frame[0] != 0x48 || frame[1] != 0x6B) return;
    if (phase == TALK && from != ecu) return;
    if (d[0] == 0x7F && phase == TALK) {  // the car says no, which is still an answer
      asking = -1;
      misses = 0;
      return;
    }
    if (d[0] != 0x41 || n < 3 || d[1] > 127) return;
    int pid = d[1], bytes = n - 2;
    d += 2;
    if (pid % 0x20 == 0) {
      if (bytes < 4) return;
      if (phase == PROBE) {
        // Several computers can answer. Use the one that knows engine speed.
        bool hasRpm = d[1] >> 4 & 1;
        if (ecuKnown && !hasRpm) return;
        ecu = from;
        ecuKnown = true;
        obd.reset();
      }
      obd.range(pid, d);
    } else {
      obd.answer(pid, d, bytes, now, 3000);
    }
    if (pid == asking && phase == TALK) {
      asking = -1;
      misses = 0;
    }
  }

  void startProbe(uint32_t now) {
    phase = PROBE;
    ecuKnown = false;
    obd.reset();
    tries = 0;
    asking = -1;
    outSize = outAt = frameSize = 0;
    lastByte = now;
  }

  void probe(uint32_t now) {
    if (sending()) return;
    if (asking < 0) {
      if (now - lastByte >= 60) ask(0, now);
      return;
    }
    if (now - lastByte < 150) return;  // also leaves time for several computers to answer
    if (ecuKnown) {
      phase = TALK;
      state = KL_CONNECTED;
      asking = -1;
      misses = failures = tried = 0;
      return;
    }
    asking = -1;
    if (++tries >= 3) nextMethod(now);
  }

  void talk(uint32_t now) {
    if (sending() || frameSize || now - lastByte < 60) return;  // the car needs 55 ms of quiet before a question
    if (asking >= 0) {
      if (now - lastByte < 150) return;
      asking = -1;
      if (++misses >= 6) {
        state = KL_SEARCHING;
        obd.clearValues();
        protocol = KP_NONE;
        tried = 0;
        // The car forgets us after 5 seconds of silence, and only then listens for a start.
        listen(now, 5500);
        return;
      }
    }
    static const bool NONE[SLOT_COUNT] = {};
    int best = obd.next(now, NONE, misses > 2);
    if (best >= 0) ask(best, now);
    else if (now - askedAt > 1000) ask(0, now);  // nothing needed, but silence would end the connection
  }

  // ---------- KWP1281 ----------
  // Messages are blocks: length, counter, title, data, 03. Whoever listens answers every
  // byte but the last with its opposite, and the two sides take turns.

  uint8_t block[64];
  int blockAt = 0, scan = 0, turn = 0, askedGroup = -1;
  uint8_t counter = 0, opposite = 0;
  bool owed = false, awaiting = false, mySend = false, ready = false;
  uint32_t actAt = 0;

  void startVw(uint32_t now) {
    blockAt = 0;
    counter = 0;
    owed = awaiting = mySend = ready = false;
    askedGroup = -1;
    actAt = now;
    for (GroupAnswer &g : groups) g.missing = false;
  }

  void vwLost(uint32_t now) {
    bool was = state == KL_CONNECTED;
    state = KL_SEARCHING;
    protocol = KP_NONE;
    if (was) {
      failures = tried = 0;
      listen(now, 3000);
    } else {
      rest(KL_NO_ANSWER, now);
    }
  }

  void vwByte(uint8_t b, uint32_t now) {
    if (mySend) {
      if (!awaiting || b != opposite) return vwLost(now);
      awaiting = false;
      actAt = now;
      return;
    }
    if (blockAt >= (int)sizeof block) return vwLost(now);
    block[blockAt++] = b;
    if (block[0] < 3 || block[0] >= (int)sizeof block) return vwLost(now);
    if (blockAt <= block[0]) {
      owed = true;
      opposite = ~b;
      actAt = now;
      return;
    }
    if (b != 0x03 || (ready && block[1] != (uint8_t)(counter + 1))) return vwLost(now);
    counter = block[1];
    blockAt = 0;
    vwBlock(block[2], block + 3, block[0] - 3, now);
  }

  void sendBlock(uint8_t title, int data, uint32_t now, int pause = 10) {
    int n = 0;
    block[n++] = data < 0 ? 3 : 4;
    block[n++] = counter + 1;
    block[n++] = title;
    if (data >= 0) block[n++] = data;
    block[n] = 0x03;
    counter++;
    mySend = true;
    blockAt = 0;
    awaiting = false;
    actAt = now + pause;
  }

  void vwBlock(uint8_t title, const uint8_t *d, int n, uint32_t now) {
    if (title == 0xE7 && askedGroup >= 0) {
      GroupAnswer &g = groups[askedGroup];
      g.size = n > 12 ? 12 : n;
      g.size -= g.size % 3;
      memcpy(g.data, d, g.size);
      g.fresh = true;
      for (int i = 0; i < valueCount; i++) {
        const VwValue &w = wantedValues[i];
        if (w.group != askedGroup || w.field * 3 > g.size) continue;
        const uint8_t *f = d + (w.field - 1) * 3;
        float v = vwValue(f[0], f[1], f[2]);
        if (!isnan(v)) own[w.source] = {v * w.scale + w.offset, now, 5000};
      }
    } else if (askedGroup >= 0) {
      groups[askedGroup].missing = true;  // refused, or in a form not known here
    }
    askedGroup = -1;
    // The module introduces itself first. Its first acknowledge means it is our turn to ask.
    if (title == 0x09 && !ready) {
      ready = true;
      state = KL_CONNECTED;
      failures = tried = 0;
    }
    int group = ready ? nextGroup() : -1;
    if (group > 0) {
      askedGroup = group;
      sendBlock(0x29, group, now);
    } else {
      sendBlock(0x09, -1, now, ready ? 200 : 10);  // nothing to ask, but silence would end the connection
    }
  }

  // The groups the setup uses, in turn. While someone watches, every other question looks
  // through all groups.
  int nextGroup() {
    turn++;
    if (obd.watching && (turn % 2 || !valueCount))
      for (int i = 0; i < MAX_GROUP; i++) {
        scan = scan % MAX_GROUP + 1;
        if (!groups[scan].missing) return scan;
      }
    for (int i = 0; i < valueCount; i++) {
      valueTurn = (valueTurn + 1) % valueCount;
      int g = wantedValues[valueTurn].group;
      bool again = false;  // two values from one group need one question
      for (int k = 0; k < valueTurn; k++) again |= wantedValues[k].group == g;
      if (!again && !groups[g].missing) return g;
    }
    return -1;
  }
  int valueTurn = 0;

  void vwTick(uint32_t now) {
    if (now - lastByte > 1000) return vwLost(now);
    if (echoes || (int32_t)(now - actAt) < 1) return;
    if (owed) {
      owed = false;
      put(opposite, now);
    } else if (mySend && !awaiting) {
      uint8_t b = block[blockAt];
      bool last = blockAt++ == block[0];
      if (last) {
        mySend = false;
        blockAt = 0;
      } else {
        awaiting = true;
        opposite = ~b;
      }
      put(b, now);
    }
  }
};
