// Runs gauge/link.h on a PC, talking over stdin and stdout. Used by link_test.mjs.
#include <chrono>
#include <map>
#include <string>
#include <poll.h>
#include <unistd.h>
#include "link.h"
#include "unpack.h"
#include "version.h"

static uint32_t now() {
  return (uint32_t)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

struct Host : LinkHost {
  std::map<int, std::string> faces;
  int current = -1;
  bool isNight = false;
  void send(const char *t) override { printf("%s\n", t); }
  void describe() override {
    printf("@GAUGE {\"id\":\"A1B2C3D4E5F6\",\"name\":\"%s\",\"version\":\"%s\",\"link\":6,\"deflate\":true,\"warnStyles\":[\"whole\",\"past\",\"fade\",\"bands\"],\"parts\":[\"needle\",\"arc\",\"number\",\"alert\",\"nodata\",\"sprite\",\"fill\",\"particles\",\"pointer\"],\"sources\":[\"speed\",\"rpm\",\"coolant_temp\",\"boost\",\"lambda\",\"fuel_pressure\",\"oil_pressure\",\"battery\",\"fuel_level\",\"oil_temp\",\"intake_temp\"],\"extras\":[\"i4\",\"show\",\"backgrounds\",\"flash\",\"outline\",\"custom\"],\"format\":1,\"screen\":[480,480],\"maxBytes\":%u,\"slots\":8,\"current\":%d,\"night\":%s,\"faces\":[",
           escaped(name).c_str(), FIRMWARE_VERSION, MAX_FACE_BYTES, current, isNight ? "true" : "false");
    const char *comma = "";
    for (auto &f : faces) {
      printf("%s{\"slot\":%d,\"name\":\"%s\"}", comma, f.first, f.second.c_str());
      comma = ",";
    }
    printf("]}\n");
  }
  uint8_t *faceBuffer(uint32_t n) override { return (uint8_t *)malloc(n); }
  std::string setup = "{\"version\":1,\"demo\":true}";
  bool isLive = false, isWatching = false;
  void setupArrived(uint8_t *d, uint32_t n) override {
    static Setup s;
    std::string text((char *)d, n);
    free(d);
    const char *e = SetupReader().read(text.c_str(), n, s);
    if (e) {
      printf("@ERROR %s\n", e);
      return;
    }
    setup = text;
    printf("@SAVED 0\n");
  }
  void sendSetup() override { printf("@CURRENT %s\n", setup.c_str()); }
  void live(bool on) override { isLive = on; }
  void watch(bool on) override { isWatching = on; }
  void report() {
    if (isLive)
      printf("@LIVE {\"demo\":false,\"values\":[88,1726,90,null,1,null,null,14.1,62,98,null],\"from\":[\"obd\",\"obd\",\"obd\",\"\",\"sensor\",\"\",\"\",\"obd\",\"obd\",\"obd\",\"\"],"
             "\"custom\":[{\"id\":\"x_trans1\",\"value\":187.4,\"from\":\"sensor\"}],"
             "\"volts\":[0.6,1.41,0.5,0.5,null,null,null,null,null,null,null,null],"
             "\"can\":{\"state\":\"connected\",\"kbps\":500,\"frames\":1234,\"pids\":[5,12,13,51,66,99]},"
             "\"kline\":{\"state\":\"connected\",\"protocol\":\"kwp1281\",\"keys\":\"018A\",\"pids\":[]}}\n");
    if (isWatching) printf("@MSG 1F0 s 0102FF3810270708 55\n@MSG 3E9 s 00112233 7\n@PID 0C 1AF8\n@PID 05 82\n@PID 63 0190\n@GROUP 17 2 240102136421402832050A79\n");
  }
  void faceArrived(uint8_t *d, uint32_t n) override {
    static Face f;
    const char *e = FaceReader().read(d, n, f);
    free(d);
    if (e) {
      printf("@ERROR %s\n", e);
      return;
    }
    printf("@SAVING\n");
    int slot = 0;
    while (faces.count(slot) && faces[slot] != f.name) slot++;
    faces[slot] = f.name;
    current = slot;
    printf("@SAVED %d\n", slot);
  }
  void done(bool ok) { printf(ok ? "@DONE\n" : "@ERROR there is no face there\n"); }
  void show(int s) override {
    if (faces.count(s)) current = s;
    done(faces.count(s));
  }
  void remove(int s) override { done(faces.erase(s)); }
  void night(bool on) override {
    isNight = on;
    done(true);
  }
  void lost(bool) override { done(true); }
  void demo(bool) override { done(true); }
  std::string name = "Gauge-1A2B";
  static std::string escaped(const std::string &s) {
    std::string out;
    for (char c : s) {
      if (c == '"' || c == '\\') out += '\\';
      out += c;
    }
    return out;
  }
  void rename(const char *n) override {
    name = n;
    done(true);
  }
  int tuned[3] = {1, 16, 2};
  void sendScreen() override { printf("@SCREEN {\"edge\":%d,\"mhz\":%d,\"drive\":%d}\n", tuned[0], tuned[1], tuned[2]); }
  void screen(int e, int m, int d) override {
    tuned[0] = e;
    tuned[1] = m;
    tuned[2] = d;
    done(true);
  }
  void pattern(bool) override {}
  std::string mode = "off";
  bool isLocked = false, shown = false;
  void sendRadio() override {
    printf("@RADIO {\"mode\":\"%s\",\"running\":%s,\"failed\":false,\"network\":\"Gauge-1A2B\",\"password\":\"k7mq2wxe9t\",\"address\":\"http://192.168.4.1\",\"phones\":0}\n",
           mode.c_str(), mode == "off" ? "false" : "true");
  }
  void radio(const char *m) override {
    mode = m;
    done(true);
  }
  bool locked() override { return isLocked; }
  void askForCode() override { shown = true; }
  bool tryCode(uint32_t c) override {
    if (shown && c == 12345) isLocked = false;  // shown as 012345
    return !isLocked;
  }
  bool unpackFace(const uint8_t *in, uint32_t n, uint8_t *out, uint32_t outSize) override { return unpack(in, n, out, outSize); }
  void newPassword() override { done(true); }
};

// Pass "locked" to act like a new Bluetooth connection.
int main(int argc, char **) {
  setvbuf(stdout, nullptr, _IONBF, 0);
  Host host;
  static Link link(host);
  host.isLocked = argc > 1;
  uint8_t in[1024];
  for (;;) {
    pollfd p = {0, POLLIN, 0};
    if (poll(&p, 1, 20) > 0) {
      ssize_t n = read(0, in, sizeof in);
      if (n <= 0) return 0;
      link.feed(in, n, now());
    }
    link.tick(now());
    static uint32_t last = 0;
    if (!link.receiving() && now() - last > 150) {
      last = now();
      host.report();
    }
  }
}
