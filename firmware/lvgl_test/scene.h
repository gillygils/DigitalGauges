// The three test faces. Uses only LVGL, so it can also be drawn on a PC.
//
// Ticks are painted once into a background picture. Each frame redraws only the
// small boxes the needles and numbers touch.
#pragma once
#include <lvgl.h>
#include <math.h>
#include <initializer_list>
#include <stdio.h>

static const int SCREEN = 480;
static const int MAX_DIALS = 4;

struct Dial {
  int cx, cy;
  float r;  // outer radius of the ticks
  float value;
  lv_point_t tip, left, right;
  lv_obj_t *needle;
  lv_obj_t *number;
  int shown;
};

static const char *const SCENE_NAMES[] = {"1 needle", "needle + number", "4 needles + 4 numbers"};
static const int SCENE_COUNT = 3;

static Dial dials[MAX_DIALS];
static int dialCount = 0;
static uint16_t *background = nullptr;
static lv_image_dsc_t backgroundImage;

// ---------- background picture ----------

static uint16_t mix565(uint16_t under, uint8_t r, uint8_t g, uint8_t b, float a) {
  float ur = ((under >> 11) & 31) * 255.0f / 31, ug = ((under >> 5) & 63) * 255.0f / 63, ub = (under & 31) * 255.0f / 31;
  int nr = (int)(ur + (r - ur) * a), ng = (int)(ug + (g - ug) * a), nb = (int)(ub + (b - ub) * a);
  return (uint16_t)(((nr & 0xF8) << 8) | ((ng & 0xFC) << 3) | (nb >> 3));
}

static float dialAngle(float value) { return (135.0f + 270.0f * value) * 3.14159265f / 180.0f; }

static void paintTick(const Dial &d, float value, float r0, float r1, float thick, bool red) {
  float a = dialAngle(value), c = cosf(a), s = sinf(a);
  float mx = d.cx + c * (r0 + r1) / 2, my = d.cy + s * (r0 + r1) / 2;
  float halfLen = (r1 - r0) / 2, halfW = thick / 2;
  int reach = (int)(halfLen + halfW) + 2;
  for (int y = (int)my - reach; y <= (int)my + reach; y++)
    for (int x = (int)mx - reach; x <= (int)mx + reach; x++) {
      if (x < 0 || y < 0 || x >= SCREEN || y >= SCREEN) continue;
      float along = fabsf((x - mx) * c + (y - my) * s) - halfLen;
      float across = fabsf(-(x - mx) * s + (y - my) * c) - halfW;
      float cover = 0.5f - fmaxf(along, across);
      if (cover <= 0) continue;
      uint16_t *p = &background[y * SCREEN + x];
      *p = mix565(*p, red ? 255 : 230, red ? 40 : 230, red ? 30 : 230, fminf(cover, 1.0f));
    }
}

static void paintDial(const Dial &d) {
  float k = d.r / 228.0f;
  int parts = d.r > 150 ? 40 : 20;
  for (int i = 0; i <= parts; i++) {
    bool major = i % 5 == 0;
    float thick = (major ? 6 : 2) * k;
    paintTick(d, (float)i / parts, d.r - (major ? 38 : 20) * k, d.r, fmaxf(thick, 1.5f), i * 8 >= parts * 7);
  }
}

// ---------- needles ----------

static void drawNeedle(lv_event_t *e) {
  const Dial *d = (const Dial *)lv_event_get_user_data(e);
  lv_layer_t *layer = lv_event_get_layer(e);

  lv_draw_triangle_dsc_t tri;
  lv_draw_triangle_dsc_init(&tri);
  tri.p[0].x = d->tip.x;
  tri.p[0].y = d->tip.y;
  tri.p[1].x = d->left.x;
  tri.p[1].y = d->left.y;
  tri.p[2].x = d->right.x;
  tri.p[2].y = d->right.y;
  tri.color = lv_color_make(255, 110, 0);
  lv_draw_triangle(layer, &tri);

  int cap = (int)(d->r * 0.09f);
  lv_draw_rect_dsc_t dot;
  lv_draw_rect_dsc_init(&dot);
  dot.radius = LV_RADIUS_CIRCLE;
  dot.bg_color = lv_color_make(40, 40, 40);
  lv_area_t box = {d->cx - cap, d->cy - cap, d->cx + cap, d->cy + cap};
  lv_draw_rect(layer, &dot, &box);
}

static float needleTail(const Dial &d) { return d.r * 0.15f; }
static float needleLength(const Dial &d) { return d.r * 0.79f; }
static float needleHalfBase(const Dial &d) { return d.r * 0.035f; }

static void placeNeedle(Dial &d) {
  float a = dialAngle(d.value), c = cosf(a), s = sinf(a);
  float t = needleTail(d), n = needleLength(d), w = needleHalfBase(d);
  d.tip = {(int32_t)lroundf(d.cx + c * n), (int32_t)lroundf(d.cy + s * n)};
  d.left = {(int32_t)lroundf(d.cx - c * t - s * w), (int32_t)lroundf(d.cy - s * t + c * w)};
  d.right = {(int32_t)lroundf(d.cx - c * t + s * w), (int32_t)lroundf(d.cy - s * t - c * w)};
}

// One box around a slanted needle would be mostly empty, so use several small ones.
// Each box covers the needle's old and new position. LVGL tracks 32 areas at most
// and redraws the whole screen beyond that, so small dials use fewer boxes.
static void markNeedle(const Dial &from, const Dial &to) {
  int boxes = to.r > 150 ? 6 : 4;
  float half = needleHalfBase(to);
  for (int i = 0; i < boxes; i++) {
    float f0 = (float)i / boxes, f1 = (float)(i + 1) / boxes;
    float minX = SCREEN, minY = SCREEN, maxX = 0, maxY = 0;
    for (const Dial *d : {&from, &to})
      for (float f : {f0, f1}) {
        float bx = (d->left.x + d->right.x) / 2.0f, by = (d->left.y + d->right.y) / 2.0f;
        float x = bx + (d->tip.x - bx) * f, y = by + (d->tip.y - by) * f;
        minX = fminf(minX, x);
        maxX = fmaxf(maxX, x);
        minY = fminf(minY, y);
        maxY = fmaxf(maxY, y);
      }
    float pad = half * (1 - f0) + 2;
    lv_area_t box = {(int32_t)floorf(minX - pad), (int32_t)floorf(minY - pad), (int32_t)ceilf(maxX + pad),
                     (int32_t)ceilf(maxY + pad)};
    lv_obj_invalidate_area(to.needle, &box);
  }
}

// ---------- scenes ----------

static void addDial(int cx, int cy, float r, bool number) {
  Dial &d = dials[dialCount++];
  d = {};
  d.cx = cx;
  d.cy = cy;
  d.r = r;
  d.shown = -1;
  paintDial(d);
  placeNeedle(d);

  if (number) {
    d.number = lv_label_create(lv_screen_active());
    lv_obj_set_style_text_font(d.number, r > 150 ? &lv_font_montserrat_48 : &lv_font_montserrat_28, 0);
    lv_obj_set_style_text_color(d.number, lv_color_white(), 0);
    lv_obj_set_style_text_align(d.number, LV_TEXT_ALIGN_CENTER, 0);
    int w = (int)(r * 0.6f);
    lv_obj_set_width(d.number, w);
    lv_obj_set_pos(d.number, cx - w / 2, cy + (int)(r * 0.48f));
    lv_label_set_text(d.number, "0");
  }

  d.needle = lv_obj_create(lv_screen_active());
  lv_obj_remove_style_all(d.needle);
  lv_obj_set_pos(d.needle, cx - (int)r, cy - (int)r);
  lv_obj_set_size(d.needle, (int)r * 2, (int)r * 2);
  lv_obj_add_event_cb(d.needle, drawNeedle, LV_EVENT_DRAW_MAIN, &d);
}

// bg must hold 480x480 16-bit pixels.
static void loadScene(int scene, uint16_t *bg) {
  lv_obj_clean(lv_screen_active());
  lv_obj_set_scrollable(lv_screen_active(), false);
  dialCount = 0;
  background = bg;
  for (int i = 0; i < SCREEN * SCREEN; i++) bg[i] = 0;

  backgroundImage = {};
  backgroundImage.header.magic = LV_IMAGE_HEADER_MAGIC;
  backgroundImage.header.cf = LV_COLOR_FORMAT_RGB565;
  backgroundImage.header.w = SCREEN;
  backgroundImage.header.h = SCREEN;
  backgroundImage.header.stride = SCREEN * 2;
  backgroundImage.data_size = SCREEN * SCREEN * 2;
  backgroundImage.data = (const uint8_t *)bg;
  lv_image_set_src(lv_image_create(lv_screen_active()), &backgroundImage);

  if (scene < 2) {
    addDial(240, 240, 228, scene == 1);
  } else {
    addDial(145, 145, 90, true);
    addDial(335, 145, 90, true);
    addDial(145, 335, 90, true);
    addDial(335, 335, 90, true);
  }
}

// The demo motion, shared by both drawing methods.
static void moveDials(uint32_t ms) {
  for (int i = 0; i < dialCount; i++) dials[i].value = 0.5f - 0.5f * cosf(ms / (1500.0f + 200.0f * i) + i);
}

static void updateScene(uint32_t ms) {
  moveDials(ms);
  for (int i = 0; i < dialCount; i++) {
    Dial &d = dials[i];
    Dial before = d;
    placeNeedle(d);
    if (before.tip.x != d.tip.x || before.tip.y != d.tip.y || before.left.x != d.left.x || before.left.y != d.left.y ||
        before.right.x != d.right.x || before.right.y != d.right.y) {
      markNeedle(before, d);
    }
    int shown = (int)(d.value * 160 + 0.5f);
    if (d.number && shown != d.shown) {
      d.shown = shown;
      char text[8];
      snprintf(text, sizeof text, "%d", shown);
      lv_label_set_text(d.number, text);
    }
  }
}
