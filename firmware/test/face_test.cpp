// Tests gauge/face.h and gauge/draw.h on a PC. Needs cJSON.c and cJSON.h.
//   g++ -fsanitize=address,undefined -I<cjson> -I../gauge face_test.cpp <cjson>/cJSON.c -o face_test
//   ./face_test ../faces [folder with previews from make_samples.mjs]
#include <stdlib.h>
#include <algorithm>
#include <string>
#include <vector>
#include "draw.h"

static uint16_t buffers[2][SCREEN * SCREEN], full[SCREEN * SCREEN];
static int failures = 0;

static std::vector<uint8_t> load(const std::string &path) {
  std::vector<uint8_t> v;
  if (FILE *f = fopen(path.c_str(), "rb")) {
    uint8_t b[65536];
    for (size_t n; (n = fread(b, 1, sizeof b, f)) > 0;) v.insert(v.end(), b, b + n);
    fclose(f);
  }
  return v;
}

static void check(bool ok, const char *what, const std::string &id) {
  if (!ok) {
    failures++;
    printf("FAIL %s: %s\n", id.c_str(), what);
  }
}

// speed, rpm, coolant_temp, boost, lambda, fuel_pressure, oil_pressure, battery, fuel_level, oil_temp, intake_temp
static const float LOW[] = {0, 600, 40, -80, 0.7f, 100, 40, 10.5f, 0, 20, -20}, HIGH[] = {250, 7800, 130, 200, 1.3f, 600, 650, 15.8f, 100, 150, 80};

static void savePpm(const std::string &path, const uint16_t *p) {
  FILE *f = fopen(path.c_str(), "wb");
  fprintf(f, "P6 480 480 255\n");
  for (int i = 0; i < SCREEN * SCREEN; i++) {
    int r = p[i] >> 11, g = p[i] >> 5 & 63, b = p[i] & 31;
    uint8_t c[3] = {(uint8_t)(r << 3 | r >> 2), (uint8_t)(g << 2 | g >> 4), (uint8_t)(b << 3 | b >> 2)};
    fwrite(c, 1, 3, f);
  }
  fclose(f);
}

static void againstPreview(const std::string &id, const Face &face, const std::string &dir) {
  struct { const char *name; bool night; float v[SOURCE_COUNT]; } cases[] = {
      {"middle", false, {105, 4200, 90, 60, 0.95f, 300, 310, 13.8f, 60}},
      {"warning", true, {240, 7000, 120, 180, 1.2f, 100, 60, 11.2f, 5}},
      {"lost", false, {NAN, NAN, NAN, NAN, NAN, NAN, NAN, NAN, NAN}}};
  for (auto &c : cases) {
    std::vector<uint8_t> want = load(dir + "/" + id + "." + c.name + ".rgba");
    if (want.empty()) continue;
    static FaceDrawer d;
    d.setFace(&face);
    d.update(c.v, 1000, c.night);
    d.drawAll(full, 0);
    // Whole-pixel digits can sit half a pixel from the app's, which moves edges by up to half of full brightness.
    int far = 0;
    for (int i = 1; i < SCREEN * SCREEN - 1; i++) {
      int got[3] = {(full[i] >> 11) << 3, (full[i] >> 5 & 63) << 2, (full[i] & 31) << 3}, best = 255;
      for (int side = -1; side <= 1; side++) {
        int worst = 0;
        for (int k = 0; k < 3; k++) worst = std::max(worst, abs(got[k] - (want[(i + side) * 4 + k] & 0xF8)));
        best = std::min(best, worst);
      }
      float cx = i % SCREEN - 239.5f, cy = i / SCREEN - 239.5f;
      if (best > 128 && cx * cx + cy * cy < 239 * 239) far++;  // the corners are never seen
    }
    printf("  %-6s %-8s clearly different pixels: %d\n", id.c_str(), c.name, far);
    check(far < 20, "does not match the app preview", id);
    savePpm(dir + "/" + id + "." + c.name + ".ppm", full);
  }
}

static void partialEqualsFull(const std::string &id, const Face &face) {
  static FaceDrawer d;
  d.setFace(&face);
  float v[SOURCE_COUNT];
  memcpy(v, LOW, sizeof v);
  bool night = false;
  d.update(v, 16, night);
  d.drawAll(buffers[0], 0);
  d.drawAll(buffers[1], 1);
  uint64_t total = 0;
  uint32_t most = 0;
  int bad = 0;
  for (int f = 0; f < 1500; f++) {
    for (int i = 0; i < SOURCE_COUNT; i++) {
      v[i] = LOW[i] + (HIGH[i] - LOW[i]) * (0.5f - 0.5f * cosf(f / (60.0f + 9 * i) + i));
      if (f % 400 > 370) v[i] = NAN;
    }
    if (f % 300 == 299) {
      night = !night;
      d.update(v, 19, night);
      d.drawAll(buffers[0], 0);
      d.drawAll(buffers[1], 1);
      continue;
    }
    d.update(v, f % 50 == 0 ? 400 : 19, night);
    d.pixels = 0;
    FaceDrawer before = d;
    d.drawChanges(buffers[f & 1], f & 1);
    total += d.pixels;
    most = std::max(most, d.pixels);
    if (f % 3 == 0) {
      before.drawAll(full, 0);
      if (memcmp(full, buffers[f & 1], sizeof full)) bad++;
    }
  }
  printf("  %-6s redraws %u pixels a frame on average, %u at most\n", id.c_str(), (unsigned)(total / 1500), most);
  check(bad == 0, "partial redraw differs from a full one", id);
}

static void setCrc(std::vector<uint8_t> &f) {
  uint32_t c = crc32Of(f.data() + 32, f.size() - 32);
  memcpy(&f[12], &c, 4);
}

// Damaged files with a corrected checksum. None may crash, whether refused or not.
static void survivesDamage(const std::string &id, const std::vector<uint8_t> &good) {
  static Face face;
  static FaceDrawer d;
  std::vector<uint8_t> f = good;
  f[good.size() / 2] ^= 1;
  check(FaceReader().read(f.data(), f.size(), face) != nullptr, "accepted a wrong checksum", id);
  uint32_t at = read32(&good[16]), len = read32(&good[20]);
  int refused = 0;
  srand(7);
  for (int n = 0; n < 250; n++) {
    f = good;
    int edits = 1 + rand() % 3;
    for (int k = 0; k < edits; k++) {
      uint32_t p = n % 10 == 0 ? rand() % 32 : at + rand() % len;
      f[p] = n % 3 ? "0123456789-.,:{}[]\"e"[rand() % 20] : rand();
    }
    setCrc(f);
    if (FaceReader().read(f.data(), f.size(), face)) {
      refused++;
      continue;
    }
    d.setFace(&face);
    d.update(HIGH, 19, true);
    d.drawAll(buffers[0], 0);
    d.update(LOW, 400, true);
    d.drawChanges(buffers[0], 0);
  }
  printf("  %-6s 250 damaged copies: %d refused, none crashed\n", id.c_str(), refused);
}

// The same face with every bar's warning style changed.
static std::vector<uint8_t> withWarn(const std::vector<uint8_t> &f, const std::string &style, const char *zones = nullptr) {
  uint32_t at = read32(&f[16]), len = read32(&f[20]), assets = read32(&f[24]);
  std::string text((const char *)&f[at], len);
  if (zones)
    for (size_t p = 0; (p = text.find("\"zones\":[]", p)) != std::string::npos; p += 9) text.replace(p, 10, std::string("\"zones\":") + zones);
  const std::string mark = "\"type\":\"arc\",";
  for (size_t p = 0; (p = text.find(mark, p)) != std::string::npos; p += mark.size() + 1)
    text.insert(p, "\"warn\":\"" + style + "\","), p += style.size() + 9;
  while ((32 + text.size()) % 4) text += ' ';
  std::vector<uint8_t> out(f.begin(), f.begin() + 32);
  out.insert(out.end(), text.begin(), text.end());
  uint32_t start = out.size();
  out.insert(out.end(), f.begin() + assets, f.end());
  uint32_t size = out.size(), layoutAt = 32, layoutSize = text.size();
  memcpy(&out[8], &size, 4);
  memcpy(&out[16], &layoutAt, 4);
  memcpy(&out[20], &layoutSize, 4);
  memcpy(&out[24], &start, 4);
  setCrc(out);
  return out;
}

static int countColor(const uint16_t *p, uint16_t c) {
  int n = 0;
  for (int i = 0; i < SCREEN * SCREEN; i++) n += p[i] == c;
  return n;
}

static void warnStyles(const std::string &dir, const char *saveTo) {
  std::vector<uint8_t> four = load(dir + "/four.dgf");
  static Face face;
  static FaceDrawer d;
  for (std::string style : {"past", "fade", "whole"}) {
    std::vector<uint8_t> f = withWarn(four, style);
    const char *error = FaceReader().read(f.data(), f.size(), face);
    if (error) printf("%s\n", error);
    check(!error, "refused a warning style", style);
    if (error) continue;
    partialEqualsFull("4 " + style, face);
    // speed, rpm, coolant, boost, lambda, fuel, oil, battery. RPM and boost past their limits, oil below its own.
    float ok[] = {100, 6000, 90, 100, 1, 300, 300, 14, 50}, high[] = {100, 7600, 90, 190, 1, 300, 60, 14, 50};
    const Element *rpm = nullptr;
    for (int i = 0; i < face.elementCount; i++)
      if (face.elements[i].type == ARC && face.channels[face.elements[i].channel].source == 1) rpm = &face.elements[i];
    uint16_t normal = rpm->color.c[0], warn = rpm->zones[0].color.c[0];
    d.setFace(&face);
    d.update(ok, 1000, false);
    d.drawAll(full, 0);
    int normalBefore = countColor(full, normal);
    d.update(high, 1000, false);
    d.drawAll(full, 0);
    int normalAfter = countColor(full, normal);
    if (saveTo) savePpm(std::string(saveTo) + "/warn-" + style + ".ppm", full);
    check(countColor(full, warn) > 1000, "no warning color", style);
    if (style == "past") check(normalAfter > normalBefore / 2, "the part below the limit kept its color", style);
    else check(normalAfter < normalBefore / 2, "the whole bar changed", style);
    if (style == "fade") {
      int done = countColor(full, warn);  // the numbers and words change at once, the bars must not
      d.setFace(&face);
      d.update(ok, 1000, false);
      d.update(high, 100, false);
      d.drawAll(full, 0);
      check(countColor(full, warn) < done * 0.7f, "changed at once instead of fading", style);
    }
  }
}

// Three color ranges that meet, on a bar with pieces and on a solid one.
static void colorBands(const std::string &dir, const char *saveTo) {
  const char *zones = "[{\"from\":-1e9,\"to\":50,\"color\":{\"day\":\"#0000FF\"}},{\"from\":50,\"to\":100,\"color\":{\"day\":\"#00FF00\"}},"
                      "{\"from\":100,\"to\":1e9,\"color\":{\"day\":\"#FF0000\"}}]";
  static Face face;
  static FaceDrawer d;
  for (int solid = 0; solid < 2; solid++) {
    std::string id = solid ? "bands solid" : "bands";
    std::vector<uint8_t> f = withWarn(load(dir + "/speed.dgf"), "bands", zones);
    if (solid) {  // blank out the pieces
      std::string look = "\"segments\"";
      auto p = std::search(f.begin(), f.end(), look.begin(), look.end());
      p[1] = 'x';
      setCrc(f);
    }
    const char *error = FaceReader().read(f.data(), f.size(), face);
    if (error) printf("%s\n", error);
    check(!error, "refused color ranges", id);
    if (error) continue;
    partialEqualsFull(id, face);
    const Element *bar = nullptr;
    for (int i = 0; i < face.elementCount; i++)
      if (face.elements[i].type == ARC) bar = &face.elements[i];
    float v[] = {233, 0, 0, 0, 1, 0, 0, 14, 50};  // about 145 mph
    d.setFace(&face);
    d.update(v, 1000, false);
    d.drawAll(full, 0);
    if (saveTo) savePpm(std::string(saveTo) + (solid ? "/bands1.ppm" : "/bands0.ppm"), full);
    check(countColor(full, 0x001F) > 3000 && countColor(full, 0x07E0) > 3000 && countColor(full, 0xF800) > 3000, "a range is missing", id);
    // The bar's own color must not show anywhere, not even as a thin line between ranges.
    check(countColor(full, bar->color.c[0]) == 0, "the normal color shows between ranges", id);
    v[0] = 48;  // 30 mph, so only the first range is lit
    d.update(v, 1000, false);
    d.drawAll(full, 0);
    check(countColor(full, 0x07E0) == 0, "an unlit range has its color", id);
  }
}

// The animated test faces at the readings where something should change.
static void animated(const std::string &dir, const char *saveTo) {
  static Face face;
  static FaceDrawer d;
  Show under = {true, -1e9f, 4, 0.5f}, middle = {true, 4, 8, 0.5f}, over = {true, 8, 1e9f, 0.5f};
  srand(3);
  for (float start = 0; start < 12; start += 0.05f) {  // starts and jumps anywhere, the gaps included
    float held = NAN;
    for (int i = 0; i < 50; i++) {
      float v = i ? (rand() % 1200) / 100.0f : start;
      held = FaceDrawer::hold(held, v, 0.5f);
      int there = FaceDrawer::shows(under, held) + FaceDrawer::shows(middle, held) + FaceDrawer::shows(over, held);
      check(there == 1, "not exactly one scene", std::to_string(v));
    }
  }
  float held = NAN;
  int changes = 0;
  bool last = true;
  for (float v : {3.f, 4.1f, 3.9f, 4.4f, 4.f, 4.3f, 4.6f, 4.1f, 4.f, 4.4f, 3.9f, 4.2f, 3.8f}) {
    held = FaceDrawer::hold(held, v, 0.5f);
    changes += FaceDrawer::shows(under, held) != last;
    last = FaceDrawer::shows(under, held);
  }
  check(changes == 2, "flickers near a limit", "gap");
  struct { const char *id; int source; float from, to; } runs[] = {{"test_coolant", 2, 4, 132}, {"test_fuel", 8, 100, 0},
                                                                      {"test_umbrella_side", 2, 45, 130}, {"test_umbrella_above", 2, 45, 130}, {"test_umbrella_turning", 2, 45, 130},
                                                                      {"test_full_screen", 1, 0, 8000}};
  for (auto &r : runs) {
    std::vector<uint8_t> f = load(dir + "/" + r.id + ".dgf");
    const char *error = FaceReader().read(f.data(), f.size(), face);
    if (error) printf("%s\n", error);
    check(!error, "refused an animated face", r.id);
    if (error) continue;
    float v[SOURCE_COUNT] = {};
    v[r.source] = r.from;
    d.setFace(&face);
    d.update(v, 1000, false);
    memset(buffers, 0, sizeof buffers);
    memset(full, 0, sizeof full);
    d.drawAll(buffers[0], 0);
    d.drawAll(buffers[1], 1);
    int bad = 0, shots = 0;
    uint32_t most = 0;
    uint64_t total = 0;
    const int FRAMES = 2400;
    for (int i = 0; i < FRAMES; i++) {
      v[r.source] = r.from + (r.to - r.from) * i / FRAMES;
      if (i > FRAMES - 100) v[r.source] = NAN;
      d.update(v, 17, false);
      d.pixels = 0;
      d.drawChanges(buffers[i & 1], i & 1);
      d.pace(i % 97 < 60 ? 9000 : 18000, 17000);
      total += d.pixels;
      most = std::max(most, d.pixels);
      if (i % 5 == 0) {
        FaceDrawer copy = d;
        copy.drawAll(full, 0);
        if (memcmp(full, buffers[i & 1], sizeof full)) bad++;
      }
      if (saveTo && i % 300 == 150) savePpm(std::string(saveTo) + "/" + r.id + "." + std::to_string(shots++) + ".ppm", buffers[i & 1]);
      if (saveTo && i == FRAMES - 1) savePpm(std::string(saveTo) + "/" + r.id + ".lost.ppm", buffers[i & 1]);
    }
    printf("  %-12s animated: %u pixels a frame on average, %u at most\n", r.id, (unsigned)(total / FRAMES), most);
    check(bad == 0, "animated redraw differs from a full one", r.id);
  }
}

// A face can show a reading the owner made up. Its value is the channel's own, not a usual source's.
static void customSource(const std::string &dir) {
  std::vector<uint8_t> f = load(dir + "/boost.dgf");
  std::string all(f.begin(), f.end());
  const std::string was = "\"source\":\"boost\"";
  size_t at = all.find(was);
  check(at != std::string::npos, "has no boost channel", "boost");
  auto readAs = [&](const char *id, Face &face) {  // the id must be as long as "boost"
    std::vector<uint8_t> g = f;
    memcpy(&g[at + was.size() - 6], id, 5);
    uint32_t crc = crc32Of(&g[FACE_HEADER], g.size() - FACE_HEADER);
    for (int i = 0; i < 4; i++) g[12 + i] = crc >> (8 * i);
    std::string error;
    FaceReader reader;  // the message is kept in it
    if (const char *e = reader.read(g.data(), g.size(), face)) error = e;
    f.swap(g);  // the face points into it
    return error;
  };
  static Face face;
  check(readAs("x_abc", face).empty(), "refused a custom reading", "x_abc");
  check(!strcmp(face.channels[0].custom, "x_abc") && face.channels[0].source == FACE_SLOT, "lost the custom reading", "x_abc");
  static FaceDrawer d;
  static uint16_t other[SCREEN * SCREEN];
  float v[READING_COUNT];
  for (float &x : v) x = NAN;
  v[3] = 100;  // real boost must not show
  d.setFace(&face);
  d.update(v, 1000, false);
  d.drawAll(full, 0);
  v[3] = NAN;
  d.setFace(&face);
  d.update(v, 1000, false);
  d.drawAll(other, 0);
  check(!memcmp(full, other, sizeof full), "shows another reading", "x_abc");
  v[FACE_SLOT] = 100;
  d.update(v, 1000, false);
  d.drawAll(other, 0);
  check(memcmp(full, other, sizeof full), "does not show the custom reading", "x_abc");
  check(readAs("X_abc", face).find("unknown source") == 0, "accepted a wrong id", "X_abc");
}

int main(int argc, char **argv) {
  for (std::string id : {"boost", "tach", "speed", "four", "mixed", "test_coolant", "test_fuel", "test_umbrella_side", "test_umbrella_above", "test_umbrella_turning", "test_full_screen"}) {
    std::vector<uint8_t> file = load(std::string(argv[1]) + "/" + id + ".dgf");
    static Face face;
    const char *error = FaceReader().read(file.data(), file.size(), face);
    if (error) printf("%s\n", error);
    check(!error, "refused a good face", id);
    if (error) continue;
    printf("%s \"%s\", %d moving parts\n", id.c_str(), face.name, face.elementCount);
    if (argc > 2) againstPreview(id, face, argv[2]);
    partialEqualsFull(id, face);
    survivesDamage(id, file);
  }
  customSource(argv[1]);
  warnStyles(argv[1], argc > 2 ? argv[2] : nullptr);
  animated(argv[1], argc > 2 ? argv[2] : nullptr);
  colorBands(argv[1], argc > 2 ? argv[2] : nullptr);
  printf(failures ? "%d FAILED\n" : "all passed\n", failures);
  return failures != 0;
}
