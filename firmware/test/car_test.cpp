// Tests gauge/setup.h and gauge/car.h on a PC, with a pretend car.
//   g++ -fsanitize=address,undefined -I<cjson> -I../gauge car_test.cpp <cjson>/cJSON.c -o car_test && ./car_test
#include <string>
#include <vector>
#include "car.h"

static int failures = 0;
#define CHECK(ok) do { if (!(ok)) { failures++; printf("FAIL line %d: %s\n", __LINE__, #ok); } } while (0)
static bool near(float a, float b, float by = 0.01f) { return fabsf(a - b) <= by; }

struct FakeCar : CanPort {
  int rate = 500;         // 0 means nothing is connected
  bool extended = false, chatty = true, answers = true, odd = false;
  std::vector<uint8_t> pids = {0x05, 0x0A, 0x0B, 0x0C, 0x0D, 0x0F, 0x20, 0x24, 0x2F, 0x33, 0x40, 0x42, 0x5C};
  int now = 0, listening = 0, startedAt = 0;
  bool on = false;
  uint32_t sent = 0, sentWrongRate = 0, errs = 0;
  uint8_t service = 1;
  std::vector<std::pair<int, CanFrame>> queue;

  bool start(int kbps, bool listenOnly) override {
    on = true;
    listening = listenOnly;
    startedAt = kbps;
    errs = 0;
    queue.clear();
    return true;
  }
  void stop() override { on = false; }
  uint32_t errors() override { return errs; }
  bool working() override { return true; }

  void reply(uint8_t ecu, int pid, std::vector<uint8_t> d) {
    CanFrame f = {extended ? 0x18DAF100u | ecu : 0x7E8u + ecu, extended, 8, {(uint8_t)(d.size() + 2), 0x41, (uint8_t)pid}};
    for (size_t i = 0; i < d.size(); i++) f.data[3 + i] = d[i];
    queue.push_back({now + 12, f});
  }
  std::vector<uint8_t> bits(int base, const std::vector<uint8_t> &have) {
    std::vector<uint8_t> b(4);
    for (int p : have)
      if (p > base && p <= base + 32) b[(p - base - 1) / 8] |= 0x80 >> ((p - base - 1) % 8);
    return b;
  }
  bool send(const CanFrame &f) override {
    CHECK(on && !listening);
    sent++;
    service = f.data[1];
    CHECK(service == 1);
    if (startedAt != rate) sentWrongRate++;
    if (startedAt != rate || f.extended != extended || !answers) return true;
    int pid = f.data[2];
    bool broadcast = f.id == 0x7DF || f.id == 0x18DB33F1;
    if (pid == 0 && broadcast) reply(1, 0, bits(0, {0x0D}));  // the gearbox answers too, and first
    if (!broadcast && f.id != (extended ? 0x18DA10F1u : 0x7E0u)) return true;
    uint8_t engine = extended ? 0x10 : 0;
    if (pid % 32 == 0) reply(engine, pid, bits(pid, pids));
    else if (pid == 0x05) reply(engine, pid, {130});
    else if (pid == 0x0A) reply(engine, pid, {100});
    else if (pid == 0x0B) reply(engine, pid, {180});
    else if (pid == 0x0C) reply(engine, pid, {0x1A, 0xF8});
    else if (pid == 0x0D) reply(engine, pid, {88});
    else if (pid == 0x24) reply(engine, pid, {0x66, 0x66, 0x80, 0});
    else if (pid == 0x2F) reply(engine, pid, {153});
    else if (pid == 0x0F) reply(engine, pid, {15});
    else if (pid == 0x5C) reply(engine, pid, {140});
    else if (pid == 0x33) reply(engine, pid, {90});
    else if (pid == 0x42) reply(engine, pid, {0x37, 0x14});
    return true;
  }
};

static void run(FakeCar &fake, Car &car, int ms) {
  for (int end = fake.now + ms; fake.now < end; fake.now++) {
    if (fake.on && fake.rate && fake.chatty && fake.now % 10 == 0) {
      if (fake.startedAt == fake.rate && !fake.odd) car.receive({0x1F0, false, 8, {1, 2, 0xFF, 0x38, 0x10, 0x27, 7, 8}}, fake.now);
      else fake.errs++;
    }
    for (size_t i = 0; i < fake.queue.size();) {
      if (fake.queue[i].first <= fake.now) {
        CanFrame f = fake.queue[i].second;
        fake.queue.erase(fake.queue.begin() + i);
        car.receive(f, fake.now);
      } else i++;
    }
    car.tick(fake.now);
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

static float get(Car &car, FakeCar &f, const char *source) {
  bool own;
  return car.value(sourceIndex(source), f.now, own);
}

static void connects(int rate, bool extended, bool chatty) {
  static FakeCar fake;
  fake = FakeCar();
  fake.rate = rate;
  fake.extended = extended;
  fake.chatty = chatty;
  static Car car(fake);
  car.configure(parse(R"({"version":1,"can":{"mode":"obd"}})"), 0);
  car.want((1u << SOURCE_COUNT) - 1);
  run(fake, car, 6000);
  printf("  %d kbit/s, %s ids, %s: %s\n", rate, extended ? "long" : "short", chatty ? "busy" : "silent", CAR_STATE_NAMES[car.status()]);
  CHECK(car.status() == CAR_CONNECTED);
  CHECK(car.kbps() == rate);
  if (chatty) CHECK(fake.sentWrongRate == 0);
  CHECK(near(get(car, fake, "rpm"), 1726));
  CHECK(near(get(car, fake, "speed"), 88));
  CHECK(near(get(car, fake, "coolant_temp"), 90));
  CHECK(near(get(car, fake, "boost"), 90));  // 180 manifold - 90 outside air
  CHECK(near(get(car, fake, "lambda"), 0.8f));
  CHECK(near(get(car, fake, "fuel_pressure"), 300));
  CHECK(near(get(car, fake, "battery"), 14.1f));
  CHECK(near(get(car, fake, "fuel_level"), 60));
  CHECK(near(get(car, fake, "oil_temp"), 100));
  CHECK(near(get(car, fake, "intake_temp"), -25));
  CHECK(isnan(get(car, fake, "oil_pressure")));  // no standard reading exists
  // Losing the car must clear the values, not freeze them, and it must come back.
  fake.answers = false;
  fake.chatty = false;
  run(fake, car, 8000);
  CHECK(isnan(get(car, fake, "rpm")) && isnan(get(car, fake, "coolant_temp")));
  CHECK(car.status() != CAR_CONNECTED);
  fake.answers = true;
  run(fake, car, 9000);
  CHECK(car.status() == CAR_CONNECTED && near(get(car, fake, "rpm"), 1726));
}

int main() {
  for (int rate : {500, 250})
    for (bool ext : {false, true})
      for (bool chatty : {true, false}) connects(rate, ext, chatty);

  {  // traffic it cannot understand: never send
    static FakeCar fake;
    fake.odd = true;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"obd"}})"), 0);
    run(fake, car, 20000);
    CHECK(car.status() == CAR_UNKNOWN_BUS && fake.sent == 0);
  }
  {  // listen mode never sends, and picks values out of the car's own messages
    static FakeCar fake;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"listen","signals":[
      {"source":"oil_pressure","id":496,"byte":4,"bytes":2,"little":true,"scale":0.05},
      {"source":"boost","id":496,"byte":2,"bytes":2,"signed":true,"scale":0.5,"offset":10}]}})"), 0);
    run(fake, car, 3000);
    CHECK(car.status() == CAR_LISTENING && fake.sent == 0);
    CHECK(near(get(car, fake, "oil_pressure"), 500));
    CHECK(near(get(car, fake, "boost"), -90));
    CHECK(car.seenCount() == 1 && car.seenAt(0).count > 100);
    fake.chatty = false;
    run(fake, car, 1500);
    CHECK(isnan(get(car, fake, "oil_pressure")));
  }
  for (int rate : CAN_SPEEDS) {  // listening finds every common speed, and still never sends
    static FakeCar fake;
    fake = FakeCar();
    fake.rate = rate;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"listen","signals":[
      {"source":"fuel_level","id":496,"byte":3,"bytes":1,"shift":3,"bits":4,"scale":10}]}})"), 0);
    run(fake, car, 8000);
    CHECK(car.status() == CAR_LISTENING && car.kbps() == rate && fake.sent == 0);
    CHECK(near(get(car, fake, "fuel_level"), 70));  // 0x38 is 0 0111 000
    car.configure(parse(R"({"version":1,"can":{"mode":"obd"}})"), fake.now);
    run(fake, car, 8000);
    if (rate != 500 && rate != 250) CHECK(fake.sent == 0);
  }
  {  // a speed set by hand is the only one tried
    static FakeCar fake;
    fake.rate = 100;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"obd","kbps":100}})"), 0);
    run(fake, car, 5000);
    CHECK(car.status() == CAR_LISTENING && car.kbps() == 100 && fake.sent == 0);
    fake.chatty = false;
    car.configure(parse(R"({"version":1,"can":{"mode":"obd","kbps":100}})"), fake.now);
    run(fake, car, 9000);
    CHECK(fake.sent == 0);
  }
  {  // seven bits, with a warning lamp in the eighth
    static FakeCar fake;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"listen","signals":[{"source":"fuel_level","id":800,"byte":2,"bytes":1,"bits":7,"scale":1.818}]}})"), 0);
    bool own;
    car.receive({800, false, 8, {0, 0, 0x80 | 33, 0, 0, 0, 0, 0}}, 5);
    CHECK(near(car.value(8, 6, own), 60));
  }
  {  // watching reports every reading the car has
    static FakeCar fake;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"obd"}})"), 0);
    car.watch(true);
    run(fake, car, 5000);
    uint8_t d[4];
    for (int pid : {0x05, 0x0A, 0x0B, 0x0C, 0x0D, 0x24, 0x33, 0x42}) CHECK(car.takePid(pid, d) > 0);
    CHECK(car.takePid(0x0C, d) == 0);
  }
  {  // nothing plugged in
    static FakeCar fake;
    fake.rate = 0;
    static Car car(fake);
    car.configure(parse(R"({"version":1,"can":{"mode":"obd"}})"), 0);
    run(fake, car, 10000);
    CHECK(car.status() == CAR_NO_ANSWER);
  }

  {  // sensors
    Setup s = parse(R"({"version":1,"inputs":[
      {"chip":0,"pin":1,"source":"lambda","divider":1.6667,"minVolts":0.05,"maxVolts":4.95,"points":[[0,0.680272],[5,1.360544]]},
      {"chip":0,"pin":0,"source":"boost","divider":1.6667,"minVolts":0.2,"maxVolts":4.8,"zero":101,"ratiometric":true,
       "points":[[0.5,0],[2.5,150],[4.5,300]]},
      {"chip":1,"pin":1,"source":"supply","divider":1.6667,"minVolts":4,"maxVolts":6,"points":[[0,0],[5,5]]}]})");
    float adc[ADC_INPUTS], v[SLOT_COUNT];
    bool has[SLOT_COUNT] = {};
    for (float &a : adc) a = NAN;
    adc[1] = 2.35f / 1.6667f;
    adc[0] = 2.5f / 1.6667f;
    adc[5] = 5.0f / 1.6667f;
    sensorValues(s, adc, v, has);
    CHECK(near(v[4] * 14.7f, 14.7f));
    CHECK(near(v[3], 49, 0.05f));
    CHECK(has[4] && has[3] && !has[1]);
    adc[5] = 4.8f / 1.6667f;
    adc[0] = 2.4f / 1.6667f;  // same pressure, lower supply
    sensorValues(s, adc, v, has);
    CHECK(near(v[3], 49, 0.05f));
    adc[1] = 0;  // wire fell off
    adc[0] = 4.99f / 1.6667f;
    sensorValues(s, adc, v, has);
    CHECK(isnan(v[4]) && isnan(v[3]));
    adc[1] = NAN;  // the ADC stopped answering
    sensorValues(s, adc, v, has);
    CHECK(isnan(v[4]));
  }
  {  // the owner's own readings, from a sensor and from the car's own messages
    Setup s = parse(R"({"version":1,"inputs":[
      {"chip":2,"pin":0,"source":"x_trans1","divider":1.6667,"minVolts":0.2,"maxVolts":4.8,"points":[[0.5,100],[4.5,300]]}],
      "can":{"mode":"listen","signals":[
      {"source":"x_gear","id":496,"byte":2,"bytes":2,"signed":true,"scale":0.5,"offset":10},
      {"source":"oil_pressure","id":496,"byte":4,"bytes":2,"little":true,"scale":0.05}]}})");
    CHECK(s.customCount == 2 && !strcmp(s.custom[0], "x_trans1") && !strcmp(s.custom[1], "x_gear"));
    static FakeCar fake;
    static Car car(fake);
    car.configure(s, 0);
    run(fake, car, 3000);
    float adc[ADC_INPUTS], v[READING_COUNT];
    bool has[SLOT_COUNT] = {}, own;
    for (float &a : adc) a = NAN;
    adc[8] = 2.5f / 1.6667f;
    for (int i = 0; i < SLOT_COUNT; i++) v[i] = car.value(i, fake.now, own);
    sensorValues(s, adc, v, has);
    CHECK(near(v[SOURCE_COUNT], 200, 0.05f) && has[SOURCE_COUNT]);
    CHECK(near(v[SOURCE_COUNT + 1], -90) && near(v[6], 500));
    // The face finds them by id. One the setup does not have is no data.
    Face face = {};
    face.channelCount = 4;
    strcpy(face.channels[0].custom, "x_gear");
    strcpy(face.channels[2].custom, "x_trans1");
    strcpy(face.channels[3].custom, "x_other");
    customForFace(s, &face, v);
    CHECK(near(v[FACE_SLOT], -90) && isnan(v[FACE_SLOT + 1]) && near(v[FACE_SLOT + 2], 200, 0.05f) && isnan(v[FACE_SLOT + 3]));
    adc[8] = 0;  // wire fell off
    sensorValues(s, adc, v, has);
    customForFace(s, &face, v);
    CHECK(isnan(v[FACE_SLOT + 2]));
  }
  {  // no more of them than fit
    std::string list;
    for (int i = 0; i <= MAX_CUSTOM; i++) {
      list += std::string(i ? "," : "") + R"({"source":"x_r)" + std::to_string(i) + R"(","id":1,"byte":0,"bytes":1,"scale":1})";
      std::string text = R"({"version":1,"can":{"signals":[)" + list + "]}}";
      CHECK(!errorOf(text.c_str()) == (i < MAX_CUSTOM));
    }
  }
  for (const char *bad : {"x_", "x_A", "x_a-b", "x_12345678901234", "y_a", "x"}) CHECK(!isCustomId(bad));
  CHECK(errorOf(R"({"version":1,"can":{"kbps":300}})"));
  CHECK(errorOf(R"({"version":1,"can":{"signals":[{"source":"rpm","id":1,"byte":0,"bytes":1,"shift":4,"bits":5,"scale":1}]}})"));
  CHECK(errorOf(R"({"version":1,"can":{"signals":[{"source":"x_Bad","id":1,"byte":0,"bytes":1,"scale":1}]}})"));
  CHECK(errorOf("{"));
  CHECK(errorOf(R"({"version":2})"));
  CHECK(errorOf(R"({"version":1,"can":{"mode":"send"}})"));
  CHECK(errorOf(R"({"version":1,"inputs":[{"chip":0,"pin":0,"source":"boost","divider":1,"minVolts":0,"maxVolts":5,"points":[[1,0]]}]})"));
  CHECK(errorOf(R"({"version":1,"inputs":[{"chip":0,"pin":0,"source":"boost","divider":1,"minVolts":0,"maxVolts":5,"points":[[2,0],[1,5]]}]})"));
  CHECK(errorOf(R"({"version":1,"can":{"signals":[{"source":"rpm","id":1,"byte":7,"bytes":2,"scale":1}]}})"));
  printf(failures ? "%d FAILED\n" : "all passed\n", failures);
  return failures != 0;
}
