// Words on the gauge's own screens, and the 6-digit code that a phone must send
// before it can use the gauge.
#pragma once
#include <stdint.h>
#include "code_text.h"
#include "unpack.h"

// Writes white words in the middle of the screen, starting at row `top`.
static void drawText(uint16_t *out, const PackedText &text, int top) {
  // Unpacked the first time it is needed, and kept.
  static uint8_t *ready[TEXT_COUNT] = {};
  uint8_t *&p = ready[text.index];
  size_t bytes = (text.w + 1) / 2 * text.h;
  if (!p) {
    p = (uint8_t *)malloc(bytes);
    if (p && !unpack(text.data, text.size, p, bytes)) {
      free(p);
      p = nullptr;
    }
    if (!p) return;
  }
  for (int y = 0; y < text.h; y++)
    for (int x = 0; x < text.w; x++) {
      int v = p[y * ((text.w + 1) / 2) + x / 2] >> (x & 1 ? 0 : 4) & 15;
      if (v) out[(top + y) * 480 + (480 - text.w) / 2 + x] = (v * 2) << 11 | (v * 4) << 5 | v * 2;
    }
}

static void codeBox(uint16_t *out, int x0, int y0, int w, int h, uint16_t color) {
  for (int y = y0; y < y0 + h; y++)
    for (int x = x0; x < x0 + w; x++) out[y * 480 + x] = color;
}

// One digit made of seven bars.
static void codeDigit(uint16_t *out, int x, int y, int digit, uint16_t color) {
  static const uint8_t BARS[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};
  const int W = 50, H = 94, T = 11, HALF = (H - T) / 2;
  uint8_t b = BARS[digit];
  if (b & 1) codeBox(out, x, y, W, T, color);
  if (b & 2) codeBox(out, x + W - T, y, T, HALF + T, color);
  if (b & 4) codeBox(out, x + W - T, y + HALF, T, HALF + T, color);
  if (b & 8) codeBox(out, x, y + H - T, W, T, color);
  if (b & 16) codeBox(out, x, y + HALF, T, HALF + T, color);
  if (b & 32) codeBox(out, x, y, T, HALF + T, color);
  if (b & 64) codeBox(out, x, y + HALF, W, T, color);
}

static void drawCode(uint16_t *out, uint32_t code) {
  for (int i = 0; i < 480 * 480; i++) out[i] = 0;
  drawText(out, CODE_TEXT, 110);
  int x = 45;
  for (uint32_t place = 100000, i = 0; place; place /= 10, i++) {
    codeDigit(out, x, 215, code / place % 10, 0xFFFF);
    x += i == 2 ? 90 : 62;
  }
}
