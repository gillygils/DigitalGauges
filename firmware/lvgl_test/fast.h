// A small drawing routine for the moving parts only: needles and numbers.
//
// Each frame it works out which piece of each screen row changed, builds that
// piece in fast internal memory (background, then number, then needle) and
// copies it to the screen buffer. Uses the faces set up by scene.h, and digits
// stored as 4-bit opacity pictures like the draft face format in app/PLAN.md.
//
// There are two screen buffers and each is one frame behind the other, so the
// last thing drawn in each buffer is remembered separately.
#pragma once
#include <string.h>
#include "scene.h"

#ifndef IRAM_ATTR
#define IRAM_ATTR
#endif

struct Span {
  int x0, x1;  // empty when x0 > x1
};

// Four edges. Inside means a*x + b*y + c > 0 for all of them, in pixels.
struct FastNeedle {
  float a[4], b[4], c[4];
  int y0, y1;
};

struct FastNumber {
  char text[8];
  int x0, x1;  // empty when x0 > x1
};

struct FastDial {
  FastNeedle needle;
  FastNumber number;
};

struct DigitSet {
  const lv_font_t *font;
  int height, rowBytes;
  int x[11], width[11];  // 0-9 and minus
  uint8_t *pixels;       // 4 bits per pixel, left pixel in the high half
};

static const uint16_t NEEDLE_COLOR = 0xFB60;  // 255, 110, 0
static const uint16_t CAP_COLOR = 0x2945;     // 40, 40, 40
static const uint16_t DIGIT_COLOR = 0xFFFF;

static DigitSet digitSets[2];
static FastDial drawn[2][MAX_DIALS];  // what each screen buffer currently holds
static FastDial wanted[MAX_DIALS];
static uint16_t rowPixels[SCREEN];

// ---------- digits ----------

static bool makeDigits(DigitSet &set, const lv_font_t *font) {
  if (set.pixels) return true;
  set.font = font;
  set.height = lv_font_get_line_height(font);
  int total = 0;
  for (int i = 0; i < 11; i++) {
    lv_font_glyph_dsc_t g;
    if (!lv_font_get_glyph_dsc(font, &g, i < 10 ? '0' + i : '-', 0)) return false;
    set.x[i] = total;
    set.width[i] = g.adv_w;
    total += g.adv_w;
  }
  set.rowBytes = (total + 1) / 2;
  uint8_t *out = (uint8_t *)calloc(set.rowBytes, set.height);
  if (!out) return false;
  for (int i = 0; i < 11; i++) {
    lv_font_glyph_dsc_t g;
    lv_font_get_glyph_dsc(font, &g, i < 10 ? '0' + i : '-', 0);
    lv_draw_buf_t *buf = lv_draw_buf_create(g.box_w, g.box_h, LV_COLOR_FORMAT_A8, LV_STRIDE_AUTO);
    if (!buf || !lv_font_get_glyph_bitmap(&g, buf)) {
      free(out);
      return false;
    }
    int top = set.height - font->base_line - g.box_h - g.ofs_y;
    for (int y = 0; y < g.box_h; y++)
      for (int x = 0; x < g.box_w; x++) {
        int px = set.x[i] + g.ofs_x + x, py = top + y;
        if (px < 0 || px >= total || py < 0 || py >= set.height) continue;
        uint8_t v = buf->data[y * buf->header.stride + x] >> 4;
        out[py * set.rowBytes + px / 2] |= px & 1 ? v : v << 4;
      }
    lv_font_glyph_release_draw_data(&g);
    lv_draw_buf_destroy(buf);
  }
  set.pixels = out;
  return true;
}

static const DigitSet &digitsFor(const Dial &d) { return digitSets[d.r > 150 ? 0 : 1]; }
static int numberTop(const Dial &d) { return d.cy + (int)(d.r * 0.48f); }
static int digitIndex(char ch) { return ch == '-' ? 10 : ch - '0'; }

static void layoutNumber(const Dial &d, int value, FastNumber &out) {
  const DigitSet &set = digitsFor(d);
  snprintf(out.text, sizeof out.text, "%d", value);
  int width = 0;
  for (const char *p = out.text; *p; p++) width += set.width[digitIndex(*p)];
  out.x0 = d.cx - width / 2;
  out.x1 = out.x0 + width - 1;
}

// ---------- needles ----------

static void layoutNeedle(const Dial &d, FastNeedle &n) {
  float angle = dialAngle(d.value), c = cosf(angle), s = sinf(angle);
  float tail = needleTail(d), len = needleLength(d);
  float base = needleHalfBase(d), tip = d.r * 0.0066f;
  if (tip < 0.75f) tip = 0.75f;

  float bx = d.cx - c * tail, by = d.cy - s * tail, tx = d.cx + c * len, ty = d.cy + s * len;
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

// The piece of row y that the needle touches, including its soft edge.
static Span IRAM_ATTR needleSpan(const FastNeedle &n, int y) {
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

// ---------- building one piece of a row ----------

// alpha 0..32
static inline __attribute__((always_inline)) uint16_t blend565(uint16_t under, uint16_t over, uint32_t alpha) {
  uint32_t u = (under | ((uint32_t)under << 16)) & 0x07E0F81F;
  uint32_t o = (over | ((uint32_t)over << 16)) & 0x07E0F81F;
  uint32_t m = (u + (((o - u) * alpha) >> 5)) & 0x07E0F81F;
  return (uint16_t)(m | (m >> 16));
}

static void IRAM_ATTR blendNeedle(const FastNeedle &n, int y, int x0, int x1) {
  Span s = needleSpan(n, y);
  if (s.x0 < x0) s.x0 = x0;
  if (s.x1 > x1) s.x1 = x1;
  if (s.x0 > s.x1) return;
  int32_t e[4], step[4];  // coverage in 1/2048ths
  for (int i = 0; i < 4; i++) {
    e[i] = (int32_t)((n.a[i] * s.x0 + n.b[i] * y + n.c[i] + 0.5f) * 2048);
    step[i] = (int32_t)(n.a[i] * 2048);
  }
  for (int x = s.x0; x <= s.x1; x++) {
    int32_t cover = e[0];
    if (e[1] < cover) cover = e[1];
    if (e[2] < cover) cover = e[2];
    if (e[3] < cover) cover = e[3];
    if (cover >= 2048) rowPixels[x] = NEEDLE_COLOR;
    else if (cover >= 64) rowPixels[x] = blend565(rowPixels[x], NEEDLE_COLOR, cover >> 6);
    e[0] += step[0];
    e[1] += step[1];
    e[2] += step[2];
    e[3] += step[3];
  }
}

static void IRAM_ATTR blendCap(const Dial &d, int y, int x0, int x1) {
  int r = (int)(d.r * 0.09f), dy = y - d.cy;
  if (dy < -r - 1 || dy > r + 1) return;
  if (x0 < d.cx - r - 1) x0 = d.cx - r - 1;
  if (x1 > d.cx + r + 1) x1 = d.cx + r + 1;
  int scale = 32 * 256 / (2 * r);
  for (int x = x0; x <= x1; x++) {
    int dx = x - d.cx;
    int cover = (((r * r - dx * dx - dy * dy) * scale) >> 8) + 16;
    if (cover >= 32) rowPixels[x] = CAP_COLOR;
    else if (cover > 0) rowPixels[x] = blend565(rowPixels[x], CAP_COLOR, cover);
  }
}

static void IRAM_ATTR blendNumber(const DigitSet &set, const FastNumber &num, int row, int x0, int x1) {
  if (row < 0 || row >= set.height || num.x0 > x1 || num.x1 < x0) return;
  const uint8_t *src = set.pixels + row * set.rowBytes;
  int x = num.x0;
  for (const char *p = num.text; *p; p++) {
    int g = *p == '-' ? 10 : *p - '0';
    for (int i = 0; i < set.width[g]; i++, x++) {
      if (x < x0 || x > x1) continue;
      int at = set.x[g] + i;
      uint32_t v = at & 1 ? src[at >> 1] & 15 : src[at >> 1] >> 4;
      if (v == 15) rowPixels[x] = DIGIT_COLOR;
      else if (v) rowPixels[x] = blend565(rowPixels[x], DIGIT_COLOR, v * 2 + 1);
    }
  }
}

static uint32_t fastPixels = 0;  // how many pixels were redrawn

static void IRAM_ATTR drawPiece(uint16_t *out, int y, int x0, int x1) {
  if (x0 < 0) x0 = 0;
  if (x1 >= SCREEN) x1 = SCREEN - 1;
  if (x0 > x1) return;
  size_t bytes = (x1 - x0 + 1) * 2;
  fastPixels += x1 - x0 + 1;
  memcpy(rowPixels + x0, background + y * SCREEN + x0, bytes);
  for (int i = 0; i < dialCount; i++) {
    const Dial &d = dials[i];
    if (d.number) blendNumber(digitsFor(d), wanted[i].number, y - numberTop(d), x0, x1);
    blendNeedle(wanted[i].needle, y, x0, x1);
    blendCap(d, y, x0, x1);
  }
  memcpy(out + y * SCREEN + x0, rowPixels + x0, bytes);
}

// ---------- frames ----------

static bool fastBegin() {
  return makeDigits(digitSets[0], &lv_font_montserrat_48) && makeDigits(digitSets[1], &lv_font_montserrat_28);
}

static void fastLayout() {
  for (int i = 0; i < dialCount; i++) {
    layoutNeedle(dials[i], wanted[i].needle);
    if (dials[i].number) layoutNumber(dials[i], (int)(dials[i].value * 160 + 0.5f), wanted[i].number);
  }
}

// Redraws everything. Needed once per buffer when a face is loaded.
static void fastDrawAll(uint16_t *out, int buffer) {
  fastLayout();
  for (int y = 0; y < SCREEN; y++) drawPiece(out, y, 0, SCREEN - 1);
  memcpy(drawn[buffer], wanted, sizeof wanted);
}

static void IRAM_ATTR fastDrawFrame(uint16_t *out, int buffer) {
  fastLayout();
  for (int i = 0; i < dialCount; i++) {
    const FastDial &was = drawn[buffer][i], &now = wanted[i];

    int y0 = was.needle.y0 < now.needle.y0 ? was.needle.y0 : now.needle.y0;
    int y1 = was.needle.y1 > now.needle.y1 ? was.needle.y1 : now.needle.y1;
    for (int y = y0; y <= y1; y++) {
      Span a = needleSpan(was.needle, y), b = needleSpan(now.needle, y);
      if (a.x0 > a.x1) a = b;
      else if (b.x0 <= b.x1) {
        if (b.x0 > a.x1 + 8 || a.x0 > b.x1 + 8) {
          drawPiece(out, y, b.x0, b.x1);
        } else {
          if (b.x0 < a.x0) a.x0 = b.x0;
          if (b.x1 > a.x1) a.x1 = b.x1;
        }
      }
      drawPiece(out, y, a.x0, a.x1);
    }

    if (dials[i].number && strcmp(was.number.text, now.number.text) != 0) {
      int x0 = was.number.x0 < now.number.x0 ? was.number.x0 : now.number.x0;
      int x1 = was.number.x1 > now.number.x1 ? was.number.x1 : now.number.x1;
      int top = numberTop(dials[i]), height = digitsFor(dials[i]).height;
      for (int y = top; y < top + height && y < SCREEN; y++) drawPiece(out, y, x0, x1);
    }
  }
  memcpy(drawn[buffer], wanted, sizeof wanted);
}
