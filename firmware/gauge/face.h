// Reads and checks a face file (.dgf). The format is described in README.md.
// Uses no ESP32 code, so it can be tested on a PC.
#pragma once
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "cJSON.h"

static const int SCREEN = 480;
static const int FACE_FORMAT = 1;
static const uint32_t FACE_HEADER = 32;
static const uint32_t MAX_FACE_BYTES = 0x140000;

static const int MAX_CHANNELS = 8;
static const int MAX_ELEMENTS = 20;
static const int MAX_ZONES = 8;
static const int MAX_GLYPHS = 16;

static const char *const SOURCE_NAMES[] = {"speed",  "rpm",           "coolant_temp", "boost",
                                           "lambda", "fuel_pressure", "oil_pressure", "battery"};
static const int SOURCE_COUNT = 8;

enum ElementType : uint8_t { NEEDLE, ARC, NUMBER, ALERT, NO_DATA };

// How a bar shows a zone color. The app calls it "warn".
enum WarnStyle : uint8_t {
  WARN_WHOLE,  // the whole bar changes at once
  WARN_PAST,   // only the part of the bar inside the zone has its color
  WARN_FADE,   // the whole bar changes over a quarter of a second
  WARN_BANDS,  // every zone has its color in its own place, even one that starts at the bottom
};

struct ColorPair {
  uint16_t c[2];  // day, night
};

struct Zone {
  float from, to;
  ColorPair color;
};

struct Mask {  // 4-bit opacity picture
  const uint8_t *data;
  int w, h, rowBytes;
};

struct DigitFont {
  Mask mask;
  int count;
  char ch[MAX_GLYPHS];
  int x[MAX_GLYPHS], w[MAX_GLYPHS];
};

struct Channel {
  int source;
  float scale, offset;
};

struct Element {
  ElementType type;
  int channel;
  ColorPair color;
  Zone zones[MAX_ZONES];
  int zoneCount;
  // Needle and arc
  float cx, cy, min, max, startDeg, sweepDeg;
  float tail, length, baseWidth, tipWidth;
  float capR, capInnerR;
  ColorPair capColor, capInnerColor;
  float rInner, rOuter, gap, marker;
  int segments;
  WarnStyle warn;
  float pastFrom[MAX_ZONES], pastTo[MAX_ZONES];  // for WARN_PAST and WARN_BANDS: each zone in degrees along the sweep, empty if from >= to
  // Number, alert and no-data mark
  int x, y, align, decimals;
  DigitFont font;
  Mask image;
  bool useAbove;
  float limit, clearAt;
};

struct Face {
  char name[40];
  const uint16_t *background[2];  // day, night
  Channel channels[MAX_CHANNELS];
  char channelNames[MAX_CHANNELS][24];
  int channelCount;
  Element elements[MAX_ELEMENTS];
  int elementCount;
};

// CRC-32, the zip and PNG kind.
static uint32_t crc32Of(const uint8_t *p, size_t n, uint32_t crc = 0) {
  static uint32_t table[256];
  if (!table[1])
    for (uint32_t i = 0; i < 256; i++) {
      uint32_t c = i;
      for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
      table[i] = c;
    }
  crc = ~crc;
  while (n--) crc = table[(crc ^ *p++) & 255] ^ (crc >> 8);
  return ~crc;
}

static uint32_t read32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint16_t read16(const uint8_t *p) { return p[0] | p[1] << 8; }

// Turns the file into a Face. The Face points into `file`, so keep it in memory.
class FaceReader {
 public:
  // Returns null if the face is good, or a message saying what is wrong.
  const char *read(const uint8_t *file, uint32_t size, Face &out) {
    error[0] = 0;
    const char *bad = checkHeader(file, size);
    if (bad) return bad;
    out = {};
    assets = file + read32(file + 24);
    assetBytes = read32(file + 28);
    cJSON *root = cJSON_ParseWithLength((const char *)file + read32(file + 16), read32(file + 20));
    if (!root) return "the layout is not valid JSON";
    layout(root, out);
    cJSON_Delete(root);
    return error[0] ? error : nullptr;
  }

  static const char *checkHeader(const uint8_t *f, uint32_t size) {
    if (size < FACE_HEADER || memcmp(f, "DGF1", 4) != 0) return "this is not a face file";
    if (read16(f + 4) != FACE_FORMAT) return "the face needs newer gauge firmware";
    if (read16(f + 6) != FACE_HEADER) return "the face header has the wrong size";
    if (read32(f + 8) != size || size > MAX_FACE_BYTES) return "the face file has the wrong size";
    uint32_t lo = read32(f + 16), ln = read32(f + 20), ao = read32(f + 24), an = read32(f + 28);
    if (lo < FACE_HEADER || lo > size || ln > size - lo) return "the layout is outside the file";
    if (ao < FACE_HEADER || ao % 4 || ao > size || an > size - ao) return "the pictures are outside the file";
    if (crc32Of(f + FACE_HEADER, size - FACE_HEADER) != read32(f + 12)) return "the face file is damaged (checksum)";
    return nullptr;
  }

 private:
  char error[96];
  const uint8_t *assets = nullptr;
  uint32_t assetBytes = 0;
  const cJSON *assetList = nullptr;

  bool fail(const char *what, const char *detail = "") {
    if (!error[0]) snprintf(error, sizeof error, "%s%s%.40s", what, detail[0] ? ": " : "", detail);
    return false;
  }

  static const cJSON *get(const cJSON *o, const char *key) { return cJSON_GetObjectItemCaseSensitive(o, key); }

  float num(const cJSON *o, const char *key, float lo, float hi) {
    const cJSON *v = get(o, key);
    if (!cJSON_IsNumber(v) || !(v->valuedouble >= lo && v->valuedouble <= hi)) {
      fail("missing or wrong number", key);
      return lo;
    }
    return (float)v->valuedouble;
  }
  float num(const cJSON *o, const char *key, float lo, float hi, float ifMissing) {
    return get(o, key) ? num(o, key, lo, hi) : ifMissing;
  }

  const char *str(const cJSON *o, const char *key) {
    const cJSON *v = get(o, key);
    if (cJSON_IsString(v)) return v->valuestring;
    fail("missing text", key);
    return "";
  }

  bool hexColor(const cJSON *v, uint16_t &out) {
    unsigned n;
    char extra;
    if (!cJSON_IsString(v) || strlen(v->valuestring) != 7 || sscanf(v->valuestring, "#%6x%c", &n, &extra) != 1)
      return fail("wrong color");
    out = ((n >> 8) & 0xF800) | ((n >> 5) & 0x07E0) | ((n >> 3) & 0x001F);
    return true;
  }

  ColorPair color(const cJSON *o) {
    ColorPair p = {};
    const cJSON *c = get(o, "color");
    if (!hexColor(get(c, "day"), p.c[0])) return p;
    p.c[1] = p.c[0];
    if (get(c, "night")) hexColor(get(c, "night"), p.c[1]);
    return p;
  }

  // Finds a picture and checks that all of it is inside the file.
  const uint8_t *asset(const char *name, const char *format, int &w, int &h, const cJSON **entry = nullptr) {
    const cJSON *a = get(assetList, name);
    if (!a) {
      fail("missing picture", name);
      return nullptr;
    }
    if (strcmp(str(a, "format"), format) != 0) {
      fail("wrong picture format", name);
      return nullptr;
    }
    w = (int)num(a, "w", 1, 2048);
    h = (int)num(a, "h", 1, SCREEN);
    double offset = num(a, "offset", 0, MAX_FACE_BYTES), length = num(a, "length", 1, MAX_FACE_BYTES);
    bool rgb = format[0] == 'r';
    double need = rgb ? (double)w * 2 * h : (double)((w + 1) / 2) * h;
    if (error[0]) return nullptr;
    if (length < need || offset + length > assetBytes || (rgb && (uint32_t)offset % 2)) {
      fail("picture outside the file", name);
      return nullptr;
    }
    if (entry) *entry = a;
    return assets + (uint32_t)offset;
  }

  const uint16_t *backgroundPicture(const char *name) {
    int w = 0, h = 0;
    const uint8_t *p = asset(name, "rgb565", w, h);
    if (p && (w != SCREEN || h != SCREEN)) {
      fail("the background must be 480x480");
      return nullptr;
    }
    return (const uint16_t *)p;
  }

  void mask(const char *name, Mask &m, const cJSON **entry = nullptr) {
    m.data = asset(name, "a4", m.w, m.h, entry);
    m.rowBytes = (m.w + 1) / 2;
  }

  void font(const char *name, DigitFont &f) {
    const cJSON *entry = nullptr, *g;
    mask(name, f.mask, &entry);
    if (!f.mask.data) return;
    cJSON_ArrayForEach(g, get(entry, "glyphs")) {
      const cJSON *x = cJSON_GetArrayItem(g, 0), *w = cJSON_GetArrayItem(g, 1);
      if (strlen(g->string) != 1 || !cJSON_IsNumber(x) || !cJSON_IsNumber(w) || x->valueint < 0 || w->valueint < 0 ||
          x->valueint > f.mask.w || w->valueint > f.mask.w - x->valueint || f.count >= MAX_GLYPHS) {
        fail("wrong digit in font", name);
        return;
      }
      f.ch[f.count] = g->string[0];
      f.x[f.count] = x->valueint;
      f.w[f.count++] = w->valueint;
    }
    for (const char *need = "0123456789-"; *need; need++)
      if (!memchr(f.ch, *need, f.count)) fail("a digit is missing from font", name);
  }

  void zones(const cJSON *o, Element &e) {
    const cJSON *z;
    cJSON_ArrayForEach(z, get(o, "zones")) {
      if (e.zoneCount >= MAX_ZONES) {
        fail("too many zones");
        return;
      }
      Zone &out = e.zones[e.zoneCount++];
      out.from = num(z, "from", -1e9f, 1e9f);
      out.to = num(z, "to", -1e9f, 1e9f);
      out.color = color(z);
    }
  }

  void dialFields(const cJSON *o, Element &e) {
    // In the file, whole numbers are the lines between pixels, as on a web canvas.
    e.cx = num(o, "cx", -SCREEN, SCREEN * 2) - 0.5f;
    e.cy = num(o, "cy", -SCREEN, SCREEN * 2) - 0.5f;
    e.min = num(o, "min", -1e9f, 1e9f);
    e.max = num(o, "max", -1e9f, 1e9f);
    e.startDeg = num(o, "startDeg", -720, 720);
    e.sweepDeg = num(o, "sweepDeg", -360, 360);
    if (!(e.max > e.min)) fail("max must be above min");
    if (e.sweepDeg == 0) fail("sweepDeg must not be zero");
  }

  // Works out where each zone lies along a bar. A zone that starts at or below `min`
  // is a low warning. The bar always passes through it, so it is left out here (except
  // with WARN_BANDS) and colors the whole bar while the reading is in it.
  static void placeZones(Element &e) {
    float sweep = fabsf(e.sweepDeg), perUnit = sweep / (e.max - e.min);
    for (int i = 0; i < e.zoneCount; i++) {
      const Zone &z = e.zones[i];
      float from = (z.from - e.min) * perUnit, to = (fminf(z.to, e.max) - e.min) * perUnit;
      if (z.to >= e.max) to = sweep + 90;  // past the soft end
      bool low = z.from <= e.min;
      if (z.to <= e.min || from >= sweep || (low && e.warn != WARN_BANDS)) from = to = 0;
      if (e.segments && to > from) {
        // A piece is never split. It belongs to the zone if its middle does.
        float each = sweep / e.segments;
        from = ceilf(from / each - 0.5f) * each;
        if (z.to < e.max) to = ceilf(to / each - 0.5f) * each;
      }
      if (low && to > from) from = -90;  // before the soft start
      e.pastFrom[i] = from;
      e.pastTo[i] = to;
    }
  }

  void element(const cJSON *o, const Face &face, Element &e) {
    const char *type = str(o, "type"), *channel = str(o, "channel");
    e.channel = -1;
    for (int i = 0; i < face.channelCount; i++)
      if (!strcmp(channel, face.channelNames[i])) e.channel = i;
    if (e.channel < 0) {
      fail("unknown channel", channel);
      return;
    }
    e.color = color(o);
    zones(o, e);

    if (!strcmp(type, "needle")) {
      e.type = NEEDLE;
      dialFields(o, e);
      e.tail = num(o, "tail", 0, SCREEN);
      e.length = num(o, "length", 1, SCREEN);
      e.baseWidth = num(o, "baseWidth", 1, 100);
      e.tipWidth = num(o, "tipWidth", 1, 100);
      if (const cJSON *cap = get(o, "cap")) {
        e.capR = num(cap, "r", 0, 200);
        e.capColor = color(cap);
        if (const cJSON *inner = get(cap, "inner")) {
          e.capInnerR = num(inner, "r", 0, e.capR);
          e.capInnerColor = color(inner);
        }
      }
    } else if (!strcmp(type, "arc")) {
      e.type = ARC;
      dialFields(o, e);
      e.rInner = num(o, "rInner", 0, SCREEN);
      e.rOuter = num(o, "rOuter", 1, SCREEN);
      if (e.rOuter <= e.rInner) fail("rOuter must be above rInner");
      if (const cJSON *look = get(o, "look")) {
        e.segments = (int)num(look, "segments", 0, 200, 0);
        e.gap = num(look, "gap", 0, 90, 0);
        e.marker = num(look, "marker", 0, 180, 0);
      }
      const cJSON *warn = get(o, "warn");
      const char *style = cJSON_IsString(warn) ? warn->valuestring : "";
      // A marker is too short to show part of itself in another color.
      if (!strcmp(style, "past") && e.marker == 0) e.warn = WARN_PAST;
      else if (!strcmp(style, "bands") && e.marker == 0) e.warn = WARN_BANDS;
      else if (!strcmp(style, "fade")) e.warn = WARN_FADE;
      if (!error[0]) placeZones(e);
    } else if (!strcmp(type, "number")) {
      e.type = NUMBER;
      e.x = (int)lroundf(num(o, "x", -SCREEN, SCREEN * 2));
      e.y = (int)lroundf(num(o, "y", -SCREEN, SCREEN * 2));
      const char *align = str(o, "align");
      e.align = !strcmp(align, "left") ? 0 : !strcmp(align, "right") ? 2 : 1;
      e.decimals = (int)num(o, "decimals", 0, 3);
      font(str(o, "font"), e.font);
    } else if (!strcmp(type, "alert") || !strcmp(type, "nodata")) {
      e.type = type[0] == 'a' ? ALERT : NO_DATA;
      e.x = (int)lroundf(num(o, "x", -SCREEN, SCREEN * 2));
      e.y = (int)lroundf(num(o, "y", -SCREEN, SCREEN * 2));
      mask(str(o, "image"), e.image);
      if (e.type == ALERT) {
        e.useAbove = get(o, "above") != nullptr;
        e.limit = num(o, e.useAbove ? "above" : "below", -1e9f, 1e9f);
        e.clearAt = num(o, e.useAbove ? "clearBelow" : "clearAbove", -1e9f, 1e9f, e.limit);
      }
    } else {
      fail("unknown element", type);
    }
  }

  void layout(const cJSON *root, Face &out) {
    snprintf(out.name, sizeof out.name, "%s", str(root, "name"));
    const cJSON *screen = get(root, "screen");
    if (num(screen, "w", 1, 4096) != SCREEN || num(screen, "h", 1, 4096) != SCREEN) fail("the face is for another screen");
    assetList = get(root, "assets");

    const cJSON *bg = get(root, "background");
    out.background[0] = backgroundPicture(str(bg, "day"));
    out.background[1] = get(bg, "night") ? backgroundPicture(str(bg, "night")) : out.background[0];

    const cJSON *o;
    cJSON_ArrayForEach(o, get(root, "channels")) {
      if (out.channelCount >= MAX_CHANNELS) {
        fail("too many channels");
        return;
      }
      Channel &c = out.channels[out.channelCount];
      snprintf(out.channelNames[out.channelCount++], sizeof out.channelNames[0], "%s", o->string);
      const char *source = str(o, "source");
      c.source = -1;
      for (int i = 0; i < SOURCE_COUNT; i++)
        if (!strcmp(source, SOURCE_NAMES[i])) c.source = i;
      if (c.source < 0) fail("unknown source", source);
      c.scale = num(o, "scale", -1e6f, 1e6f, 1);
      c.offset = num(o, "offset", -1e6f, 1e6f, 0);
    }

    bool showsNoData[MAX_CHANNELS] = {};
    cJSON_ArrayForEach(o, get(root, "elements")) {
      if (out.elementCount >= MAX_ELEMENTS) {
        fail("too many moving parts");
        return;
      }
      Element &e = out.elements[out.elementCount];
      element(o, out, e);
      if (error[0]) return;
      if (e.type == NUMBER || e.type == NO_DATA) showsNoData[e.channel] = true;
      out.elementCount++;
    }
    if (!out.elementCount) fail("the face has no moving parts");
    // A failed sensor must never pass for a real zero.
    for (int i = 0; i < out.elementCount; i++)
      if (!showsNoData[out.elements[i].channel])
        fail("needs a number or a nodata mark", out.channelNames[out.elements[i].channel]);
  }
};
