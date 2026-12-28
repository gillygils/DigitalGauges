// Draws the moving parts of a face.
//
// Each frame it works out which piece of each screen row changed, builds that
// piece in fast internal memory (background, then every part on top of it) and
// copies it to the screen buffer. Uses no ESP32 code, so it can be tested on a PC.
//
// There are two screen buffers and each is one frame behind the other, so the
// last thing drawn in each buffer is remembered separately.
#pragma once
#include "face.h"

#ifndef IRAM_ATTR
#define IRAM_ATTR
#endif
#define INLINE static inline __attribute__((always_inline))

struct Span {
  int x0, x1;  // empty when x0 > x1
};

// Four edges. Inside means a*x + b*y + c > 0 for all of them, in pixels.
struct NeedleShape {
  float a[4], b[4], c[4];
  int y0, y1;
};

// How one part looks in one frame.
struct PartState {
  uint16_t color;
  bool visible;
  NeedleShape needle;
  char text[16];
  int x0, x1;        // number
  float from, to;    // arc: lit range in degrees along the sweep
};

INLINE uint16_t blend565(uint16_t under, uint16_t over, uint32_t alpha) {  // alpha 0..32
  uint32_t u = (under | ((uint32_t)under << 16)) & 0x07E0F81F;
  uint32_t o = (over | ((uint32_t)over << 16)) & 0x07E0F81F;
  uint32_t m = (u + (((o - u) * alpha) >> 5)) & 0x07E0F81F;
  return (uint16_t)(m | (m >> 16));
}

// Angle in degrees, 0..360, clockwise from the right. Accurate to about 0.001.
INLINE float fastAngle(float dx, float dy) {
  float ax = fabsf(dx), ay = fabsf(dy);
  float big = ax > ay ? ax : ay, small = ax > ay ? ay : ax;
  if (big == 0) return 0;
  float z = small / big, q = z * z;
  float a = z * (0.9998660f + q * (-0.3302995f + q * (0.1801410f + q * (-0.0851330f + q * 0.0208351f)))) * 57.2957795f;
  if (ay > ax) a = 90 - a;
  if (dx < 0) a = 180 - a;
  return dy < 0 ? 360 - a : a;
}

class FaceDrawer {
 public:
  uint32_t pixels = 0;  // how many pixels were redrawn, for tests

  // Readings are in the units of SOURCE_NAMES. NAN means no data.
  void setFace(const Face *f) {
    face = f;
    memset(alertOn, 0, sizeof alertOn);
    for (float &s : shown) s = NAN;
    numberAge = 1e9f;
  }

  // Works out the next frame. `ms` is the time since the last one.
  void update(const float *readings, float ms, bool night) {
    theme = night ? 1 : 0;
    bool newNumbers = (numberAge += ms) >= 100;  // digits changing faster are unreadable
    if (newNumbers) numberAge = 0;
    float follow = 1 - expf(-ms / 50);
    for (int i = 0; i < face->channelCount; i++) {
      const Channel &c = face->channels[i];
      float v = readings[c.source] * c.scale + c.offset;
      // Needles and bars glide. After missing data they start from the new reading.
      shown[i] = isnan(v) || isnan(shown[i]) ? v : shown[i] + (v - shown[i]) * follow;
      latest[i] = v;
      if (newNumbers || isnan(v) || isnan(printed[i])) printed[i] = v;
    }
    for (int i = 0; i < face->elementCount; i++) place(i);
  }

  void drawAll(uint16_t *out, int buffer) {
    for (int y = 0; y < SCREEN; y++) drawPiece(out, y, 0, SCREEN - 1);
    memcpy(drawn[buffer], wanted, sizeof wanted);
  }

  void drawChanges(uint16_t *out, int buffer);

 private:
  const Face *face = nullptr;
  int theme = 0;
  float shown[MAX_CHANNELS], latest[MAX_CHANNELS], printed[MAX_CHANNELS];
  bool alertOn[MAX_ELEMENTS];
  float numberAge = 0;
  PartState drawn[2][MAX_ELEMENTS], wanted[MAX_ELEMENTS];
  uint16_t row[SCREEN];

  // ---------- working out the next frame ----------

  static float share(const Element &e, float v) {
    float s = (v - e.min) / (e.max - e.min);
    return s < 0 ? 0 : s > 1 ? 1 : s;
  }

  static int glyph(const DigitFont &f, char ch) {
    for (int i = 0; i < f.count; i++)
      if (f.ch[i] == ch) return i;
    return -1;
  }

  void place(int i) {
    const Element &e = face->elements[i];
    PartState &s = wanted[i];
    float v = latest[e.channel];
    bool none = isnan(v);
    s.color = e.color.c[theme];
    float judged = e.type == NUMBER ? printed[e.channel] : v;
    if (!none)
      for (int z = 0; z < e.zoneCount; z++)
        if (judged >= e.zones[z].from && judged <= e.zones[z].to) {
          s.color = e.zones[z].color.c[theme];
          break;
        }
    s.visible = true;

    if (e.type == NEEDLE) {
      placeNeedle(e, none ? 0 : share(e, shown[e.channel]), s.needle);
    } else if (e.type == ARC) {
      float sweep = fabsf(e.sweepDeg), at = none ? 0 : share(e, shown[e.channel]);
      s.from = 0;
      s.to = at * sweep;
      if (e.segments) s.to = roundf(at * e.segments) * sweep / e.segments;
      if (e.marker > 0) {
        s.from = at * sweep - e.marker / 2;
        s.to = at * sweep + e.marker / 2;
      }
      if (none) s.from = s.to = 0;
    } else if (e.type == NUMBER) {
      if (none) {
        strcpy(s.text, "--");
      } else {
        float n = printed[e.channel];
        if (n > 999999) n = 999999;
        if (n < -99999) n = -99999;
        snprintf(s.text, sizeof s.text, "%.*f", e.decimals, n);
        if (s.text[0] == '-' && !strpbrk(s.text, "123456789")) memmove(s.text, s.text + 1, strlen(s.text));
      }
      int width = 0;
      for (const char *p = s.text; *p; p++) {
        int g = glyph(e.font, *p);
        if (g >= 0) width += e.font.w[g];
      }
      s.x0 = e.align == 0 ? e.x : e.align == 2 ? e.x - width : e.x - width / 2;
      s.x1 = s.x0 + width - 1;
    } else if (e.type == ALERT) {
      bool &on = alertOn[i];
      if (none) on = false;
      else if (e.useAbove) on = v >= (on ? e.clearAt : e.limit);
      else on = v <= (on ? e.clearAt : e.limit);
      s.visible = on;
    } else {
      s.visible = none;
    }
  }

  static void placeNeedle(const Element &e, float at, NeedleShape &n) {
    float angle = (e.startDeg + e.sweepDeg * at) * 0.01745329252f, c = cosf(angle), s = sinf(angle);
    float base = e.baseWidth / 2, tip = e.tipWidth / 2;
    float bx = e.cx - c * e.tail, by = e.cy - s * e.tail, tx = e.cx + c * e.length, ty = e.cy + s * e.length;
    float px[4] = {bx - s * base, tx - s * tip, tx + s * tip, bx + s * base};
    float py[4] = {by + c * base, ty + c * tip, ty - c * tip, by - c * base};
    float minY = py[0], maxY = py[0];
    for (int i = 0; i < 4; i++) {
      int j = (i + 1) & 3;
      float ex = px[j] - px[i], ey = py[j] - py[i], inv = 1.0f / sqrtf(ex * ex + ey * ey);
      n.a[i] = ey * inv;
      n.b[i] = -ex * inv;
      n.c[i] = -(n.a[i] * px[i] + n.b[i] * py[i]);
      minY = fminf(minY, py[i]);
      maxY = fmaxf(maxY, py[i]);
    }
    n.y0 = (int)floorf(minY) - 1;
    n.y1 = (int)ceilf(maxY) + 1;
    if (n.y0 < 0) n.y0 = 0;
    if (n.y1 >= SCREEN) n.y1 = SCREEN - 1;
  }

  // ---------- finding what changed ----------

  // The piece of row y that a needle touches, including its soft edge.
  static Span needleSpan(const NeedleShape &n, int y);

  void needleChanges(uint16_t *out, const Element &, const PartState &was, const PartState &now);

  void arcChanges(uint16_t *out, const Element &e, const PartState &was, const PartState &now) {
    if (was.color == now.color && was.from == now.from && was.to == now.to) return;
    bool sameColor = was.color == now.color && !e.marker;
    if (sameColor) {
      // Only the part between the old and new end changed.
      arcBoxes(out, e, fminf(was.to, now.to), fmaxf(was.to, now.to));
    } else {
      if (was.to > was.from) arcBoxes(out, e, was.from, was.to);
      if (now.to > now.from) arcBoxes(out, e, now.from, now.to);
    }
  }

  // Redraws a slice of a ring as a chain of small boxes.
  void arcBoxes(uint16_t *out, const Element &e, float from, float to) {
    const float STEP = 8;
    float dir = e.sweepDeg < 0 ? -1 : 1;
    for (float a = from; a < to || a == from; a += STEP) {
      float b = a + STEP < to ? a + STEP : to;
      float minX = 1e9f, minY = 1e9f, maxX = -1e9f, maxY = -1e9f;
      for (float t : {a, b})
        for (float r : {e.rInner, e.rOuter}) {
          float g = (e.startDeg + dir * t) * 0.01745329252f, x = e.cx + r * cosf(g), y = e.cy + r * sinf(g);
          minX = fminf(minX, x);
          maxX = fmaxf(maxX, x);
          minY = fminf(minY, y);
          maxY = fmaxf(maxY, y);
        }
      float pad = 2 + e.rOuter * 0.0025f;  // soft edge, plus the bulge between the corners
      drawBox(out, (int)floorf(minX - pad), (int)floorf(minY - pad), (int)ceilf(maxX + pad), (int)ceilf(maxY + pad));
    }
  }

  void drawBox(uint16_t *out, int x0, int y0, int x1, int y1) {
    if (y0 < 0) y0 = 0;
    if (y1 >= SCREEN) y1 = SCREEN - 1;
    for (int y = y0; y <= y1; y++) drawPiece(out, y, x0, x1);
  }

  // ---------- building one piece of a row ----------

  void drawPiece(uint16_t *out, int y, int x0, int x1);

  void blendNeedle(const NeedleShape &n, uint16_t color, int y, int x0, int x1);

  void blendDisc(float cx, float cy, float r, uint16_t color, int y, int x0, int x1);

  void blendArc(const Element &e, const PartState &s, int y, int x0, int x1);

  // Draws columns [from, from+width) of a 4-bit picture with its left edge at `left`.
  void blendMask(const Mask &m, int from, int width, int left, int line, uint16_t color, int x0, int x1);

  void blendNumber(const Element &e, const PartState &s, int y, int x0, int x1);
};

// These run many times a frame, so they are kept in internal memory. The compiler
// only allows that for functions written outside the class.

void IRAM_ATTR FaceDrawer::drawChanges(uint16_t *out, int buffer) {
  for (int i = 0; i < face->elementCount; i++) {
    const Element &e = face->elements[i];
    const PartState &was = drawn[buffer][i], &now = wanted[i];
    if (e.type == NEEDLE) needleChanges(out, e, was, now);
    else if (e.type == ARC) arcChanges(out, e, was, now);
    else if (e.type == NUMBER) {
      if (was.color != now.color || strcmp(was.text, now.text))
        drawBox(out, was.x0 < now.x0 ? was.x0 : now.x0, e.y, was.x1 > now.x1 ? was.x1 : now.x1, e.y + e.font.mask.h - 1);
    } else if (was.visible != now.visible) {
      drawBox(out, e.x, e.y, e.x + e.image.w - 1, e.y + e.image.h - 1);
    }
  }
  memcpy(drawn[buffer], wanted, sizeof wanted);
}

Span IRAM_ATTR FaceDrawer::needleSpan(const NeedleShape &n, int y) {
  if (y < n.y0 || y > n.y1) return {1, 0};
  float lo = 0, hi = SCREEN - 1;
  for (int i = 0; i < 4; i++) {
    float rest = n.b[i] * y + n.c[i] + 0.5f, a = n.a[i];
    if (a > 0.0001f) {
      float x = -rest / a;
      if (x > lo) lo = x;
    } else if (a < -0.0001f) {
      float x = -rest / a;
      if (x < hi) hi = x;
    } else if (rest <= 0) {
      return {1, 0};
    }
  }
  if (lo > hi) return {1, 0};
  int x0 = (int)lo, x1 = (int)hi + 1;
  return {x0, x1 >= SCREEN ? SCREEN - 1 : x1};
}

void IRAM_ATTR FaceDrawer::needleChanges(uint16_t *out, const Element &, const PartState &was, const PartState &now) {
  if (was.color == now.color && !memcmp(&was.needle, &now.needle, sizeof now.needle)) return;
  int y0 = was.needle.y0 < now.needle.y0 ? was.needle.y0 : now.needle.y0;
  int y1 = was.needle.y1 > now.needle.y1 ? was.needle.y1 : now.needle.y1;
  for (int y = y0; y <= y1; y++) {
    Span a = needleSpan(was.needle, y), b = needleSpan(now.needle, y);
    if (a.x0 > a.x1) {
      a = b;
    } else if (b.x0 <= b.x1) {
      if (b.x0 > a.x1 + 8 || a.x0 > b.x1 + 8) {
        drawPiece(out, y, b.x0, b.x1);
      } else {
        if (b.x0 < a.x0) a.x0 = b.x0;
        if (b.x1 > a.x1) a.x1 = b.x1;
      }
    }
    drawPiece(out, y, a.x0, a.x1);
  }
}

void IRAM_ATTR FaceDrawer::drawPiece(uint16_t *out, int y, int x0, int x1) {
  if (x0 < 0) x0 = 0;
  if (x1 >= SCREEN) x1 = SCREEN - 1;
  if (x0 > x1) return;
  size_t bytes = (x1 - x0 + 1) * 2;
  pixels += x1 - x0 + 1;
  memcpy(row + x0, face->background[theme] + y * SCREEN + x0, bytes);
  for (int i = 0; i < face->elementCount; i++) {
    const Element &e = face->elements[i];
    const PartState &s = wanted[i];
    if (e.type == NEEDLE) {
      blendNeedle(s.needle, s.color, y, x0, x1);
      if (e.capR > 0) blendDisc(e.cx, e.cy, e.capR, e.capColor.c[theme], y, x0, x1);
      if (e.capInnerR > 0) blendDisc(e.cx, e.cy, e.capInnerR, e.capInnerColor.c[theme], y, x0, x1);
    } else if (e.type == ARC) {
      blendArc(e, s, y, x0, x1);
    } else if (e.type == NUMBER) {
      blendNumber(e, s, y, x0, x1);
    } else if (s.visible) {
      blendMask(e.image, 0, e.image.w, e.x, y - e.y, s.color, x0, x1);
    }
  }
  memcpy(out + y * SCREEN + x0, row + x0, bytes);
}

void IRAM_ATTR FaceDrawer::blendNeedle(const NeedleShape &n, uint16_t color, int y, int x0, int x1) {
  Span s = needleSpan(n, y);
  if (s.x0 < x0) s.x0 = x0;
  if (s.x1 > x1) s.x1 = x1;
  if (s.x0 > s.x1) return;
  // Coverage in 1/65536ths. Counting from x = 0 gives the same result
  // wherever the piece starts.
  int32_t e[4], step[4];
  for (int i = 0; i < 4; i++) {
    step[i] = (int32_t)(n.a[i] * 65536);
    e[i] = (int32_t)((n.b[i] * y + n.c[i] + 0.5f) * 65536) + step[i] * s.x0;
  }
  for (int x = s.x0; x <= s.x1; x++) {
    int32_t cover = e[0];
    if (e[1] < cover) cover = e[1];
    if (e[2] < cover) cover = e[2];
    if (e[3] < cover) cover = e[3];
    if (cover >= 65536) row[x] = color;
    else if (cover >= 2048) row[x] = blend565(row[x], color, cover >> 11);
    e[0] += step[0];
    e[1] += step[1];
    e[2] += step[2];
    e[3] += step[3];
  }
}

void IRAM_ATTR FaceDrawer::blendDisc(float cx, float cy, float r, uint16_t color, int y, int x0, int x1) {
  float dy = y - cy, reach = r + 1;
  if (dy < -reach || dy > reach) return;
  if (x0 < cx - reach) x0 = (int)(cx - reach);
  if (x1 > cx + reach) x1 = (int)(cx + reach);
  float inv = 1 / (2 * r), rest = r * r - dy * dy;
  for (int x = x0; x <= x1; x++) {
    float dx = x - cx, cover = (rest - dx * dx) * inv + 0.5f;
    if (cover >= 1) row[x] = color;
    else if (cover > 0.03f) row[x] = blend565(row[x], color, (uint32_t)(cover * 32));
  }
}

void IRAM_ATTR FaceDrawer::blendArc(const Element &e, const PartState &s, int y, int x0, int x1) {
  if (s.to <= s.from) return;
  float dy = y - e.cy, reach = e.rOuter + 1;
  if (dy < -reach || dy > reach) return;
  if (x0 < e.cx - reach) x0 = (int)(e.cx - reach);
  if (x1 > e.cx + reach) x1 = (int)(e.cx + reach);
  float outer = (e.rOuter + 0.5f) * (e.rOuter + 0.5f), hole = e.rInner > 0.5f ? (e.rInner - 0.5f) * (e.rInner - 0.5f) : 0;
  float sweep = fabsf(e.sweepDeg), wrap = sweep + (360 - sweep) / 2;
  float each = e.segments ? sweep / e.segments : 0;
  for (int x = x0; x <= x1; x++) {
    float dx = x - e.cx, d2 = dx * dx + dy * dy;
    if (d2 >= outer || d2 <= hole) continue;
    float t = fastAngle(dx, dy) - e.startDeg;
    if (e.sweepDeg < 0) t = -t;
    while (t < 0) t += 360;
    while (t >= 360) t -= 360;
    if (t > wrap) t -= 360;
    float a = t - s.from, b = s.to - t;
    if (a < -2 || b < -2) {
      if (e.rInner > 30) continue;
    }
    if (each > 0 && !e.marker) {
      float piece = floorf(t / each), in = t - piece * each - e.gap / 2, left = each - e.gap - in;
      if (in < a) a = in;
      if (left < b) b = left;
    }
    float r = sqrtf(d2), perDegree = r * 0.01745329252f;
    float cover = fminf(fminf(a, b) * perDegree, fminf(e.rOuter - r, r - e.rInner)) + 0.5f;
    if (cover >= 1) row[x] = s.color;
    else if (cover > 0.03f) row[x] = blend565(row[x], s.color, (uint32_t)(cover * 32));
  }
}

void IRAM_ATTR FaceDrawer::blendMask(const Mask &m, int from, int width, int left, int line, uint16_t color, int x0, int x1) {
  if (line < 0 || line >= m.h) return;
  const uint8_t *src = m.data + line * m.rowBytes;
  if (x0 < left) x0 = left;
  if (x1 > left + width - 1) x1 = left + width - 1;
  for (int x = x0; x <= x1; x++) {
    int at = from + x - left;
    uint32_t v = at & 1 ? src[at >> 1] & 15 : src[at >> 1] >> 4;
    if (v == 15) row[x] = color;
    else if (v) row[x] = blend565(row[x], color, v * 2 + 1);
  }
}

void IRAM_ATTR FaceDrawer::blendNumber(const Element &e, const PartState &s, int y, int x0, int x1) {
  int line = y - e.y;
  if (line < 0 || line >= e.font.mask.h || s.x0 > x1 || s.x1 < x0) return;
  int left = s.x0;
  for (const char *p = s.text; *p; p++) {
    int g = glyph(e.font, *p);
    if (g < 0) continue;
    blendMask(e.font.mask, e.font.x[g], e.font.w[g], left, line, s.color, x0, x1);
    left += e.font.w[g];
  }
}
