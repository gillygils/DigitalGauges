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
static const int MAX_ELEMENTS = 24;
static const int MAX_ZONES = 8;
static const int MAX_GLYPHS = 16;
static const int MAX_BACKGROUNDS = 4;  // besides the usual one
static const int MAX_DOT_GROUPS = 3;   // particles, and the bubbles in a liquid
static const int MAX_DOTS = 48;        // in one group
static const int MAX_FRAMES = 63;
static const int MAX_LOOKS = 16;       // in one face
static const int PICTURE_LOOKS = 3;    // for one picture, besides its own colors

static const char *const SOURCE_NAMES[] = {"speed",  "rpm",           "coolant_temp", "boost",
                                           "lambda", "fuel_pressure", "oil_pressure", "battery",
                                           "fuel_level", "oil_temp", "intake_temp"};
static const int SOURCE_COUNT = 11;

// Readings the owner made up. Their ids start with "x_", and mean the same in a face
// and in the car setup. Values are kept in one list: the sources above, then the ones
// in the car setup, then a copy for each channel of the face.
static const int MAX_CUSTOM = 8;    // in one car setup
static const int CUSTOM_ID = 16;    // with the ending zero
static const int SLOT_COUNT = SOURCE_COUNT + MAX_CUSTOM;
static const int FACE_SLOT = SLOT_COUNT;
static const int READING_COUNT = FACE_SLOT + MAX_CHANNELS;

static bool isCustomId(const char *id) {
  size_t n = strlen(id);
  if (n < 3 || n >= (size_t)CUSTOM_ID || strncmp(id, "x_", 2)) return false;
  for (const char *p = id + 2; *p; p++)
    if (!((*p >= 'a' && *p <= 'z') || (*p >= '0' && *p <= '9'))) return false;
  return true;
}

enum ElementType : uint8_t { NEEDLE, ARC, NUMBER, ALERT, NO_DATA, SPRITE, FILL, PARTICLES, POINTER };
static const char *const PART_NAMES[] = {"needle", "arc", "number", "alert", "nodata", "sprite", "fill", "particles", "pointer"};
static const int PART_COUNT = 9;

enum Motion : uint8_t { FALL, BURST, RAIN, RIPPLE, RISE };  // snow, sparks, streaks, rings, bubbles
static const char *const MOTION_NAMES[] = {"fall", "burst", "rain", "ripple"};
static const int MOTION_COUNT = 4;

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

// A 16-color picture, or several frames of one below each other.
struct ColorPicture {
  const uint8_t *data;
  int w, h, rowBytes, frames;
  uint16_t colors[2][16];  // day, night
  uint16_t clear;          // one bit for each color that is see-through
};

// When a part or a background is there: from <= reading < to. A rising reading only
// counts once it is `gap` past the limit.
struct Show {
  bool used;
  float from, to, gap;
};

// Other colors for a picture while the reading is in a range.
struct Look {
  Show when;
  uint16_t colors[2][16];
};
struct Looks {
  int first, count;  // in Face::looks
};

struct Background {
  int channel;
  Show show;
  ColorPicture picture;
  Looks looks;
};

struct DigitFont {
  Mask mask;
  int count;
  char ch[MAX_GLYPHS];
  int x[MAX_GLYPHS], w[MAX_GLYPHS];
};

struct Channel {
  int source;              // place in the list of readings
  char custom[CUSTOM_ID];  // empty for the usual sources
  float scale, offset;
  float demoLow, demoHigh;  // for made-up readings of a custom one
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
  float flash;  // times a second, 0 for steady
  // An outline drawn under a number or word, from its own picture that is `pad` larger on every side
  int pad;
  DigitFont outlineFont;
  Mask outlineImage;
  ColorPair outlineColor;
  Show show;
  // Sprite. Also uses x and y.
  ColorPicture sprite;
  int shift;  // each picture pixel covers 1 << shift screen pixels
  float fps;
  bool byValue, travels;
  float frameFrom, frameTo;  // byValue: the reading at the first and last frame
  float toX, toY, travelMs;
  // Fill. Also uses min and max.
  int top, bottom;
  float wave;
  // Fill and particles
  Motion motion;
  int dots, group;
  float reach;  // how far a burst goes
  // Pointer: a picture that turns. Also uses the dial fields of a needle, sprite and shift.
  float pivotX, pivotY;  // in the picture
  bool reveals;          // shows `under` where the pointer is
  ColorPicture under;
  int underX, underY;
  Looks looks, underLooks;  // looks is also for a sprite
};

struct Face {
  char name[40];
  const uint16_t *background[2];  // day, night
  Background backgrounds[MAX_BACKGROUNDS];
  int backgroundCount;
  bool pictureBase;      // the usual background is `base` instead of background[]
  Background base;
  Look looks[MAX_LOOKS];
  int lookCount;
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
    dotGroups = 0;
    hasFill = false;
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
  int dotGroups = 0;
  bool hasFill = false;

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

  ColorPair color(const cJSON *o, const char *key = "color") {
    ColorPair p = {};
    const cJSON *c = get(o, key);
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
    if (get(a, "frames")) need *= (int)num(a, "frames", 1, MAX_FRAMES);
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

  void fullPicture(const char *name, ColorPicture &p) {
    picture(name, p);
    if (p.w != SCREEN || p.h != SCREEN || p.clear) fail("a background must be 480x480 with no clear color");
  }

  void mask(const char *name, Mask &m, const cJSON **entry = nullptr) {
    m.data = asset(name, "a4", m.w, m.h, entry);
    m.rowBytes = (m.w + 1) / 2;
  }

  // Fills day and night colors. Marks the clear ones, if asked.
  int colorList(const cJSON *colors, const char *name, uint16_t out[2][16], uint16_t *clear) {
    const cJSON *day = get(colors, "day"), *night = get(colors, "night");
    if (!night) night = day;
    int n = cJSON_GetArraySize(day);
    if (n < 1 || n > 16 || cJSON_GetArraySize(night) != n) {
      fail("a picture needs 1 to 16 colors", name);
      return 0;
    }
    for (int i = 0; i < n; i++) {
      const cJSON *d = cJSON_GetArrayItem(day, i), *k = cJSON_GetArrayItem(night, i);
      if (cJSON_IsNull(d)) {
        if (clear) *clear |= 1 << i;
      } else if (!hexColor(d, out[0][i]) || !hexColor(k, out[1][i])) {
        return 0;
      }
    }
    return n;
  }

  void looks(const cJSON *o, Looks &l, Face &face) {
    l = {face.lookCount, 0};
    const cJSON *v;
    cJSON_ArrayForEach(v, get(o, "looks")) {
      if (l.count >= PICTURE_LOOKS || face.lookCount >= MAX_LOOKS) {
        fail("too many looks");
        return;
      }
      Look &k = face.looks[face.lookCount++];
      l.count++;
      range(v, k.when);
      colorList(get(v, "colors"), "looks", k.colors, nullptr);
      if (error[0]) return;
    }
  }

  void picture(const char *name, ColorPicture &p) {
    const cJSON *entry = nullptr;
    p.data = asset(name, "i4", p.w, p.h, &entry);
    if (!p.data) return;
    p.rowBytes = (p.w + 1) / 2;
    p.frames = (int)num(entry, "frames", 1, MAX_FRAMES, 1);
    colorList(get(entry, "colors"), name, p.colors, &p.clear);
  }

  void range(const cJSON *v, Show &s) {
    s.used = true;
    s.from = num(v, "from", -1e9f, 1e9f, -1e9f);
    s.to = num(v, "to", -1e9f, 1e9f, 1e9f);
    s.gap = num(v, "gap", 0, 1e9f, 0);
    if (s.to < s.from) fail("a range has from above to");
  }

  void show(const cJSON *o, Show &s) {
    const cJSON *v = get(o, "show");
    if (v) range(v, s);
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

  int channelIndex(const char *name, const Face &face) {
    for (int i = 0; i < face.channelCount; i++)
      if (!strcmp(name, face.channelNames[i])) return i;
    fail("unknown channel", name);
    return 0;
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

  // The outline has the same digits, each `pad` wider on both sides.
  void outline(const cJSON *o, Element &e) {
    const cJSON *l = get(o, "outline");
    if (!l) return;
    e.pad = (int)num(l, "pad", 1, 40);
    e.outlineColor = color(l);
    if (e.type != NUMBER) {
      mask(str(l, "image"), e.outlineImage);
      if (e.outlineImage.w != e.image.w + 2 * e.pad || e.outlineImage.h != e.image.h + 2 * e.pad) fail("the outline has the wrong size");
      return;
    }
    DigitFont &f = e.outlineFont;
    font(str(l, "font"), f);
    bool same = f.count == e.font.count && f.mask.h == e.font.mask.h + 2 * e.pad;
    for (int i = 0; same && i < f.count; i++) same = f.ch[i] == e.font.ch[i] && f.w[i] == e.font.w[i] + 2 * e.pad;
    if (!same) fail("the outline does not match its font");
  }

  void dots(const cJSON *o, const char *key, Element &e) {
    e.dots = (int)num(o, key, 0, MAX_DOTS, 0);
    if (!e.dots) return;
    if (dotGroups >= MAX_DOT_GROUPS) fail("too many groups of particles");
    else e.group = dotGroups++;
  }

  void element(const cJSON *o, Face &face, Element &e) {
    const char *type = str(o, "type"), *channel = str(o, "channel");
    e.channel = channelIndex(channel, face);
    if (error[0]) return;
    if (strcmp(type, "sprite") && strcmp(type, "pointer")) {
      e.color = color(o);
      zones(o, e);
    }
    show(o, e.show);
    e.flash = num(o, "flash", 0, 2, 0);  // faster would be unpleasant, and unsafe for some people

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
      outline(o, e);
    } else if (!strcmp(type, "alert") || !strcmp(type, "nodata")) {
      e.type = type[0] == 'a' ? ALERT : NO_DATA;
      e.x = (int)lroundf(num(o, "x", -SCREEN, SCREEN * 2));
      e.y = (int)lroundf(num(o, "y", -SCREEN, SCREEN * 2));
      mask(str(o, "image"), e.image);
      outline(o, e);
      if (e.type == ALERT) {
        e.useAbove = get(o, "above") != nullptr;
        e.limit = num(o, e.useAbove ? "above" : "below", -1e9f, 1e9f);
        e.clearAt = num(o, e.useAbove ? "clearBelow" : "clearAbove", -1e9f, 1e9f, e.limit);
      }
    } else if (!strcmp(type, "sprite")) {
      e.type = SPRITE;
      e.x = (int)lroundf(num(o, "x", -SCREEN, SCREEN * 2));
      e.y = (int)lroundf(num(o, "y", -SCREEN, SCREEN * 2));
      picture(str(o, "image"), e.sprite);
      looks(o, e.looks, face);
      int scale = (int)num(o, "scale", 1, 4, 1);
      if (scale == 3) fail("scale must be 1, 2 or 4");
      e.shift = scale / 2;
      if (e.sprite.h << e.shift > SCREEN || e.sprite.w << e.shift > SCREEN) fail("a sprite is larger than the screen");
      e.fps = num(o, "fps", 0, 30, 0);
      if (const cJSON *f = get(o, "frameBy")) {
        e.byValue = true;
        e.frameFrom = num(f, "from", -1e9f, 1e9f);
        e.frameTo = num(f, "to", -1e9f, 1e9f);
        if (e.frameTo == e.frameFrom) fail("frameBy needs two different readings");
      }
      if (const cJSON *t = get(o, "travel")) {
        e.travels = true;
        e.toX = num(t, "x", -SCREEN, SCREEN * 2);
        e.toY = num(t, "y", -SCREEN, SCREEN * 2);
        e.travelMs = num(t, "seconds", 0.5f, 3600) * 1000;
      }
    } else if (!strcmp(type, "fill")) {
      e.type = FILL;
      if (hasFill) fail("only one fill fits in a face");
      hasFill = true;
      e.min = num(o, "min", -1e9f, 1e9f);
      e.max = num(o, "max", -1e9f, 1e9f);
      if (!(e.max > e.min)) fail("max must be above min");
      e.top = (int)num(o, "top", 0, SCREEN, 0);
      e.bottom = (int)num(o, "bottom", 0, SCREEN * 2, SCREEN);
      if (e.bottom <= e.top) fail("bottom must be below top");
      e.wave = num(o, "wave", 0, 20, 9);
      e.motion = RISE;
      dots(o, "bubbles", e);
    } else if (!strcmp(type, "particles")) {
      e.type = PARTICLES;
      const char *m = str(o, "motion");
      int motion = 0;
      while (motion < MOTION_COUNT && strcmp(m, MOTION_NAMES[motion])) motion++;
      if (motion == MOTION_COUNT) fail("unknown motion", m);
      else e.motion = (Motion)motion;
      e.reach = num(o, "reach", 5, SCREEN, 300);
      e.cx = num(o, "cx", 0, SCREEN, SCREEN / 2);
      e.cy = num(o, "cy", 0, SCREEN, SCREEN / 2);
      dots(o, "count", e);
    } else if (!strcmp(type, "pointer")) {
      e.type = POINTER;
      dialFields(o, e);
      picture(str(o, "image"), e.sprite);
      looks(o, e.looks, face);
      int scale = (int)num(o, "scale", 1, 2, 1);
      e.shift = scale / 2;
      const cJSON *p = get(o, "pivot");
      e.pivotX = num(p, "x", -SCREEN, SCREEN * 2);
      e.pivotY = num(p, "y", -SCREEN, SCREEN * 2);
      if (const cJSON *r = get(o, "reveal")) {
        e.reveals = true;
        picture(str(r, "image"), e.under);
        looks(r, e.underLooks, face);
        e.underX = (int)lroundf(num(r, "x", -SCREEN, SCREEN * 2, 0));
        e.underY = (int)lroundf(num(r, "y", -SCREEN, SCREEN * 2, 0));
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
      if (isCustomId(source)) {
        // Whether the car setup has it can change later, so that is not checked here. Without it there is no data.
        c.source = FACE_SLOT + out.channelCount - 1;
        strcpy(c.custom, source);
        const cJSON *range = get(o, "demo"), *lo = cJSON_GetArrayItem(range, 0), *hi = cJSON_GetArrayItem(range, 1);
        bool good = cJSON_IsNumber(lo) && cJSON_IsNumber(hi) && fabs(lo->valuedouble) <= 1e6 && fabs(hi->valuedouble) <= 1e6;
        if (range && !good) fail("wrong demo range", source);
        c.demoLow = good ? lo->valuedouble : 0;
        c.demoHigh = good ? hi->valuedouble : 100;
      }
      if (c.source < 0) fail("unknown source", source);
      c.scale = num(o, "scale", -1e6f, 1e6f, 1);
      c.offset = num(o, "offset", -1e6f, 1e6f, 0);
    }

    const cJSON *bg = get(root, "background");
    const char *usual = str(bg, "day");
    const cJSON *format = get(get(assetList, usual), "format");
    if (cJSON_IsString(format) && !strcmp(format->valuestring, "i4")) {
      out.pictureBase = true;
      fullPicture(usual, out.base.picture);
      looks(bg, out.base.looks, out);
      if (out.base.looks.count) out.base.channel = channelIndex(str(bg, "channel"), out);
    } else {
      out.background[0] = backgroundPicture(usual);
      out.background[1] = get(bg, "night") ? backgroundPicture(str(bg, "night")) : out.background[0];
    }

    cJSON_ArrayForEach(o, get(root, "backgrounds")) {
      if (out.backgroundCount >= MAX_BACKGROUNDS) {
        fail("too many backgrounds");
        return;
      }
      Background &b = out.backgrounds[out.backgroundCount++];
      b.channel = channelIndex(str(o, "channel"), out);
      show(o, b.show);
      if (!b.show.used) fail("a background needs show");
      fullPicture(str(o, "image"), b.picture);
      looks(o, b.looks, out);
      if (error[0]) return;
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
      if ((e.type == NUMBER && !e.show.used) || e.type == NO_DATA) showsNoData[e.channel] = true;
      out.elementCount++;
    }
    if (!out.elementCount) fail("the face has no moving parts");
    // A failed sensor must never pass for a real zero.
    for (int i = 0; i < out.elementCount; i++)
      if (!showsNoData[out.elements[i].channel])
        fail("needs a number or a nodata mark", out.channelNames[out.elements[i].channel]);
  }
};
