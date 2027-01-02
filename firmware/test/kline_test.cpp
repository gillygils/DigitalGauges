// Tests gauge/kline.h on a PC, against pretend cars that keep to the timing of a real wire.
//   g++ -fsanitize=address,undefined -I<cjson> -I../gauge kline_test.cpp <cjson>/cJSON.c -o kline_test && ./kline_test
#include <deque>
#include <string>
#include <vector>
#include "kline.h"

static int failures = 0;
#define CHECK(ok) do { if (!(ok)) { failures++; printf("FAIL line %d: %s\n", __LINE__, #ok); } } while (0)
static bool near(float a, float b, float by = 0.01f) { return fabsf(a - b) <= by; }

enum Kind { ISO, SLOW_KWP, FAST_KWP, VWCAR };

struct FakeWire : KlinePort {
  Kind kind = ISO;
  int now = 0, rate = 10400, set = 0;
  bool on = false, chip = true, stuck = false, alive = true, twoComputers = true, late = false;
  int gap = 2;  // ms between the car's bytes
  bool level = true;
  int fell = -1, pulseEnd = -1, starts = 0, requests = 0, lastActivity = -99999, minQuestionGap = 99999;
  std::vector<std::pair<int, bool>> edges;
  std::deque<std::pair<int, uint8_t>> toGauge;  // when it can be read
  // the car
  bool awake = false, needKey = false;
  int spoke = -99999;  // when either side last sent
  std::vector<uint8_t> got;
  int gotAt = 0;
  uint8_t key2 = 0x08;
  std::vector<uint8_t> pids = {0x05, 0x0B, 0x0C, 0x0D, 0x0F, 0x20, 0x2F, 0x33};

  bool start(bool) override { on = true; level = true; toGauge.clear(); return true; }
  void stop() override { on = false; level = true; pulseEnd = -1; }
  void baud(int b) override { set = b; }
  bool high() override { return !stuck && (!chip || level); }
  int read() override {
    if (toGauge.empty() || toGauge.front().first > now) return -1;
    uint8_t b = toGauge.front().second;
    toGauge.pop_front();
    return b;
  }
  void drive(bool h) override {
    CHECK(on);
    if (h != level) edges.push_back({now, h});
    level = h;
  }
  void pulseLow(int ms) override {
    CHECK(ms == 25);
    drive(false);
    pulseEnd = now + ms;
  }

  void say(int after, std::vector<uint8_t> d) {
    int t = now + after;
    if (!toGauge.empty() && toGauge.back().first + gap > t) t = toGauge.back().first + gap;
    for (uint8_t b : d) {
      toGauge.push_back({t, b});
      spoke = t;
      t += gap + 1;
    }
  }
  static std::vector<uint8_t> sum(std::vector<uint8_t> d) {
    uint8_t s = 0;
    for (uint8_t b : d) s += b;
    d.push_back(s);
    return d;
  }

  void send(uint8_t b) override {
    CHECK(on && level);
    if (chip) toGauge.push_front({now + 1, b});
    int quiet = now - spoke;
    spoke = now;
    if (!alive) return;
    if (!awake && kind == FAST_KWP && edges.size() >= 2) {  // the pulse must be 25 low, 25 high
      int low = edges.back().first - edges[edges.size() - 2].first, up = now - edges.back().first;
      if (got.empty() && !(low == 25 && up >= 24 && up <= 26)) return;
      got.push_back(b);
      if (got.size() == 5) {
        CHECK((got == std::vector<uint8_t>{0xC1, 0x33, 0xF1, 0x81, 0x66}));
        got.clear();
        awake = true;
        say(30, sum({0x83, 0xF1, 0x10, 0xC1, 0xE9, 0x8F}));
      }
      return;
    }
    if (!awake || set != rate) return;
    if (needKey) {
      needKey = false;
      CHECK(b == (uint8_t)~key2);
      if (kind == VWCAR) startVw();
      else say(30, {0xCC});
      return;
    }
    if (kind == VWCAR) return vwHears(b);
    if (got.empty()) minQuestionGap = std::min(minQuestionGap, quiet);
    else CHECK(now - gotAt >= 5 && now - gotAt <= 20);
    got.push_back(b);
    gotAt = now;
    if (got.size() < 6) return;
    std::vector<uint8_t> q(got.begin(), got.end() - 1);
    CHECK(sum(q) == got);
    got.clear();
    requests++;
    CHECK((kind == ISO ? q[0] == 0x68 && q[1] == 0x6A : q[0] == 0xC2 && q[1] == 0x33) && q[2] == 0xF1);
    CHECK(q[3] == 1);  // only ever reads
    int pid = q[4];
    if (pid == 0 && twoComputers) reply(28, 0x18, 0, bits(0, {0x0D}));
    std::vector<uint8_t> d;
    if (pid % 32 == 0) d = bits(pid, pids);
    else if (pid == 0x05) d = {130};
    else if (pid == 0x0B) d = {180};
    else if (pid == 0x0C) d = {0x1A, 0xF8};
    else if (pid == 0x0D) d = {88};
    else if (pid == 0x0F) d = {65};
    else if (pid == 0x2F) d = {153};
    else if (pid == 0x33) d = {90};
    if (pid == 0x0F && kind != ISO) say(30, sum({0x83, 0xF1, 0x10, 0x7F, 0x01, 0x12}));  // listed, but refused
    else if (d.size()) reply(pid == 0 && twoComputers ? 27 : 30, 0x10, pid, d);
  }
  std::vector<uint8_t> bits(int base, const std::vector<uint8_t> &have) {
    std::vector<uint8_t> b(4);
    for (int p : have)
      if (p > base && p <= base + 32) b[(p - base - 1) / 8] |= 0x80 >> ((p - base - 1) % 8);
    return b;
  }
  void reply(int after, uint8_t from, int pid, std::vector<uint8_t> d) {
    std::vector<uint8_t> m = {0x48, 0x6B, from, 0x41, (uint8_t)pid};
    if (kind != ISO) m = {(uint8_t)(0x80 | (d.size() + 2)), 0xF1, from, 0x41, (uint8_t)pid};
    m.insert(m.end(), d.begin(), d.end());
    if (!toGauge.empty() && toGauge.size() > 1) after += toGauge.back().first - now;
    say(after, sum(m));
  }

  // ---------- a VW instrument cluster ----------
  std::vector<uint8_t> block, rx;
  std::deque<std::vector<uint8_t>> intro;
  int blockAt = 0, groupsAsked = 0;
  uint8_t counter = 0;
  bool mine = false;
  bool dropAfter = false;

  void startVw() {
    counter = 0;
    rx.clear();
    intro = {{0xF6, '1', 'J', '0', '9', '2', '0'}, {0xF6, 'K', 'O', 'M', 'B', 'I'}};
    sendVw(intro.front(), 40);
    intro.pop_front();
  }
  void sendVw(std::vector<uint8_t> titleAndData, int after) {
    block = {(uint8_t)(titleAndData.size() + 2), ++counter};
    block.insert(block.end(), titleAndData.begin(), titleAndData.end());
    block.push_back(3);
    mine = true;
    blockAt = 1;
    say(after, {block[0]});
  }
  void vwHears(uint8_t b) {
    if (mine) {  // it must be the opposite of our last byte
      CHECK(b == (uint8_t)~block[blockAt - 1]);
      say(3, {block[blockAt++]});
      if (blockAt == (int)block.size()) mine = false;
      return;
    }
    rx.push_back(b);
    if ((int)rx.size() <= rx[0]) return say(2, {(uint8_t)~b});
    CHECK(b == 3 && rx[1] == (uint8_t)(counter + 1));
    counter = rx[1];
    uint8_t title = rx[2], group = rx[3];
    CHECK(title == 0x09 || title == 0x29);  // nothing else may ever be sent to this module
    rx.clear();
    if (title == 0x09) {
      if (intro.empty()) return sendVw({0x09}, 20);
      std::vector<uint8_t> next = intro.front();
      intro.pop_front();
      return sendVw(next, 20);
    }
    groupsAsked++;
    if (group == 1) sendVw({0xE7, 7, 100, 50, 1, 50, 90, 64, 1, 2, 44, 0, 0}, 20);     // 50 km/h, 900 rpm
    else if (group == 2) sendVw({0xE7, 36, 1, 2, 19, 100, 33, 64, 40, 50, 5, 10, 121}, 20);  // ?, 33 l, 90 ohm, 21 C
    else if (group == 3) sendVw({0xE7, 5, 10, 190}, 20);                              // 90 C, and a short answer
    else sendVw({0x0A, rx.empty() ? counter : (uint8_t)0}, 20);
  }

  // ---------- the slow start ----------
  void step() {
    if (pulseEnd >= 0 && now >= pulseEnd) {
      pulseEnd = -1;
      drive(true);
    }
    if (awake && now - spoke > 5000) awake = false;
    // Nine slow bits after a falling edge
    if (chip && fell < 0 && !level && pulseEnd < 0) {
      fell = now;
      sampled = 0;
      word = 0;
    }
    if (fell >= 0 && now == fell + 100 + 200 * sampled) {
      word |= (int)level << sampled;
      if (++sampled == 10) {
        fell = -1;
        starts++;
        int a = word >> 1 & 0xFF;
        CHECK(!(word & 1) && word >> 9);
        bool mineToo = kind == VWCAR ? a == 0x97 : a == 0x33;  // 0x17 with odd parity
        if (!alive || awake || kind == FAST_KWP || !mineToo) return;
        awake = true;
        needKey = true;
        got.clear();
        uint8_t k1 = 0x08;
        key2 = 0x08;
        if (kind == SLOW_KWP) k1 = 0xE9, key2 = 0x8F;
        if (kind == VWCAR) k1 = 0x01, key2 = late ? 0x8F : 0x8A;
        say(300, set == rate ? std::vector<uint8_t>{0x55, k1, key2} : std::vector<uint8_t>{0x1F, 0xC3});
        if (set != rate) awake = needKey = false;
      }
    }
  }
  int sampled = 0, word = 0;
};

static void run(FakeWire &w, Kline &k, int ms) {
  for (int end = w.now + ms; w.now < end; w.now++) {
    w.step();
    k.tick(w.now);
  }
}
static Setup parse(const std::string &text) {
  static Setup s;
  const char *e = SetupReader().read(text.c_str(), text.size(), s);
  if (e) printf("%s\n", e);
  CHECK(!e);
  return s;
}
static const char *errorOf(const std::string &text) {
  static Setup s;
  static SetupReader r;
  return r.read(text.c_str(), text.size(), s);
}
static float get(Kline &k, FakeWire &w, const char *source) { return k.value(sourceIndex(source), w.now); }

static const char *OBD = R"({"version":1,"kline":{"mode":"obd"}})";
static const char *VW_SETUP = R"({"version":1,"kline":{"mode":"vw","values":[
  {"source":"fuel_level","group":2,"field":2,"scale":1.818},{"source":"rpm","group":1,"field":2},
  {"source":"speed","group":1,"field":1},{"source":"coolant_temp","group":3,"field":1},{"source":"oil_temp","group":9,"field":1}]}})";

static void obd(Kind kind, int gap, const char *name, KlineProtocol expect) {
  FakeWire w;
  w.kind = kind;
  w.gap = gap;
  static Kline k(w);
  new (&k) Kline(w);
  k.want((1u << SOURCE_COUNT) - 1);
  k.configure(parse(OBD), 0);
  run(w, k, 16000);
  CHECK(k.status() == KL_CONNECTED && k.speaks() == expect);
  CHECK(near(get(k, w, "rpm"), 1726) && near(get(k, w, "speed"), 88) && near(get(k, w, "coolant_temp"), 90));
  CHECK(near(get(k, w, "boost"), 90) && near(get(k, w, "fuel_level"), 60));
  CHECK(isnan(get(k, w, "oil_pressure")));
  CHECK(kind == ISO ? near(get(k, w, "intake_temp"), 25) : isnan(get(k, w, "intake_temp")));
  CHECK(w.minQuestionGap >= 55);
  CHECK(k.supports(0x0C) && !k.supports(0x5C));
  int before = w.requests;
  k.want(1u << 1);  // only RPM
  run(w, k, 5000);
  printf("  %s, %d ms between bytes: %.1f readings a second\n", name, gap, (w.requests - before) / 5.0);
  CHECK(w.requests - before >= 15);
  k.want(0);  // nothing shown, and the connection must still live
  int starts = w.starts;
  run(w, k, 20000);
  CHECK(k.status() == KL_CONNECTED && w.starts == starts);
  // The ignition goes off and on.
  k.want(1u << 1);
  w.alive = false;
  run(w, k, 9000);
  CHECK(isnan(get(k, w, "rpm")) && k.status() != KL_CONNECTED);
  w.alive = true;
  run(w, k, 40000);
  CHECK(k.status() == KL_CONNECTED && near(get(k, w, "rpm"), 1726));
}

int main() {
  for (int gap : {0, 2, 12}) {
    obd(ISO, gap, "ISO 9141-2", KP_ISO9141);
    obd(SLOW_KWP, gap, "KWP2000 slow start", KP_KWP_SLOW);
    obd(FAST_KWP, gap, "KWP2000 fast start", KP_KWP_FAST);
  }
  for (int rate : {10400, 9600}) {
    FakeWire w;
    w.kind = VWCAR;
    w.rate = rate;
    Kline k(w);
    k.configure(parse(VW_SETUP), 0);
    run(w, k, 16000);
    CHECK(k.status() == KL_CONNECTED && k.speaks() == KP_KWP1281);
    CHECK(near(get(k, w, "fuel_level"), 60) && near(get(k, w, "rpm"), 900) && near(get(k, w, "speed"), 50));
    CHECK(near(get(k, w, "coolant_temp"), 90) && isnan(get(k, w, "oil_temp")));
    int before = w.groupsAsked;
    run(w, k, 5000);
    printf("  KWP1281 at %d: %.1f groups a second\n", rate, (w.groupsAsked - before) / 5.0);
    uint8_t d[12];
    k.watch(true);
    run(w, k, 20000);
    CHECK(k.takeGroup(2, d) == 12 && d[3] == 19 && d[4] == 100 && d[5] == 33 && k.takeGroup(2, d) == 0);
    CHECK(k.takeGroup(3, d) == 3 && k.takeGroup(9, d) == 0);
    CHECK(near(get(k, w, "fuel_level"), 60));
    w.alive = false;
    run(w, k, 8000);
    CHECK(isnan(get(k, w, "fuel_level")) && k.status() != KL_CONNECTED);
    w.alive = true;
    w.awake = false;
    w.mine = false;
    run(w, k, 50000);
    CHECK(k.status() == KL_CONNECTED && near(get(k, w, "fuel_level"), 60));
    k.configure(parse(R"({"version":1,"kline":{"mode":"vw"}})"), w.now);  // no values, nobody watching: only keeps in touch
    k.watch(false);
    run(w, k, 30000);
    CHECK(k.status() == KL_CONNECTED);
  }
  {  // a VW module that speaks something else
    FakeWire w;
    w.kind = VWCAR;
    w.late = true;
    Kline k(w);
    k.configure(parse(VW_SETUP), 0);
    run(w, k, 6000);
    CHECK(k.status() == KL_OTHER && k.keyBytes() == 0x018F);
  }
  {  // nobody there: it tells, and it slows down
    FakeWire w;
    w.alive = false;
    Kline k(w);
    k.configure(parse(OBD), 0);
    run(w, k, 9000);
    CHECK(k.status() == KL_NO_ANSWER);
    run(w, k, 60000);
    int starts = w.starts;
    run(w, k, 60000);
    CHECK(k.status() == KL_NO_ANSWER && w.starts - starts <= 5);
  }
  {  // no 12 V on the chip, or a wrong wire
    FakeWire w;
    w.chip = false;
    Kline k(w);
    k.configure(parse(OBD), 0);
    run(w, k, 3000);
    CHECK(k.status() == KL_NO_ECHO);
    w.chip = true;
    w.stuck = true;
    run(w, k, 10000);
    CHECK(k.status() == KL_LINE_LOW);
    w.stuck = false;
    run(w, k, 30000);
    CHECK(k.status() == KL_CONNECTED);
  }
  {  // a scan tool is talking: never touch the wire
    FakeWire w;
    Kline k(w);
    k.configure(parse(OBD), 0);
    for (int i = 0; i < 300; i++) {
      w.toGauge.push_back({w.now, 0x48});
      run(w, k, 100);
    }
    CHECK(k.status() == KL_BUSY && w.edges.empty() && w.requests == 0);
    run(w, k, 20000);
    CHECK(k.status() == KL_CONNECTED);
  }
  {  // random bytes at any moment must never crash it or change what it sends
    for (int seed = 1; seed <= 40; seed++) {
      srand(seed);
      FakeWire w;
      w.kind = (Kind)(seed % 4);
      w.alive = false;
      Kline k(w);
      k.watch(seed % 2);
      k.want(0xFFFF);
      k.configure(parse(w.kind == VWCAR ? VW_SETUP : OBD), 0);
      for (int i = 0; i < 4000; i++) {
        if (rand() % 3 == 0) {
          static const uint8_t LIKELY[] = {0x55, 0x08, 0x08, 0x01, 0x8A, 0x8F, 0x03, 0x48, 0x6B, 0x41, 0xE7, 0xFF};
          w.toGauge.push_back({w.now, rand() % 2 ? LIKELY[rand() % 12] : (uint8_t)rand()});
        }
        run(w, k, 1 + rand() % 20);
      }
    }
  }
  // the setup
  CHECK(errorOf(R"({"version":1,"can":{"mode":"obd"},"kline":{"mode":"obd"}})"));
  CHECK(!errorOf(R"({"version":1,"can":{"mode":"off"},"kline":{"mode":"obd","pins":"can"}})"));
  CHECK(errorOf(R"({"version":1,"kline":{"mode":"obd","pins":"own"}})"));  // the dev board's UART port
  CHECK(errorOf(R"({"version":1,"kline":{"mode":"write"}})"));
  CHECK(errorOf(R"({"version":1,"kline":{"mode":"vw","values":[{"source":"rpm","group":61,"field":1}]}})"));
  CHECK(errorOf(R"({"version":1,"kline":{"mode":"vw","values":[{"source":"rpm","group":1,"field":5}]}})"));
  printf(failures ? "%d FAILED\n" : "all passed\n", failures);
  return failures != 0;
}
