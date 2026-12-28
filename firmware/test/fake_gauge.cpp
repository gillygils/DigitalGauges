// Runs gauge/link.h on a PC, talking over stdin and stdout. Used by link_test.mjs.
#include <chrono>
#include <map>
#include <string>
#include <poll.h>
#include <unistd.h>
#include "link.h"

static uint32_t now() {
  return (uint32_t)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

struct Host : LinkHost {
  std::map<int, std::string> faces;
  int current = -1;
  bool isNight = false;
  void send(const char *t) override { printf("%s\n", t); }
  void describe() override {
    printf("@GAUGE {\"link\":1,\"format\":1,\"screen\":[480,480],\"maxBytes\":%u,\"slots\":8,\"current\":%d,\"night\":%s,\"faces\":[",
           MAX_FACE_BYTES, current, isNight ? "true" : "false");
    const char *comma = "";
    for (auto &f : faces) {
      printf("%s{\"slot\":%d,\"name\":\"%s\"}", comma, f.first, f.second.c_str());
      comma = ",";
    }
    printf("]}\n");
  }
  uint8_t *faceBuffer(uint32_t n) override { return (uint8_t *)malloc(n); }
  void faceCancelled(uint8_t *d) override { free(d); }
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
};

int main() {
  setvbuf(stdout, nullptr, _IONBF, 0);
  Host host;
  static Link link(host);
  uint8_t in[1024];
  for (;;) {
    pollfd p = {0, POLLIN, 0};
    if (poll(&p, 1, 20) > 0) {
      ssize_t n = read(0, in, sizeof in);
      if (n <= 0) return 0;
      link.feed(in, n, now());
    }
    link.tick(now());
  }
}
