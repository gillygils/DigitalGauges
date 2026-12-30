// Draws the moving parts of a face.
//
// Each frame it works out which piece of each screen row changed, builds that
// piece in fast internal memory (background, then every part on top of it) and
// copies it to the screen buffer. Uses no ESP32 code, so it can be tested on a PC.
//
// There are two screen buffers and each is one frame behind the other, so the
// last thing drawn in each buffer is remembered separately.
#pragma once
#include <stdlib.h>
#include <initializer_list>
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
  bool whole;        // arc: one color all along, even with WARN_PAST or WARN_BANDS
  int16_t x, y;      // sprite
  uint8_t strips[SCREEN / 16 + 1];  // sprite: the frame shown in each 16 screen rows, plus 64 * look, or HIDDEN
  uint8_t look, underLook;  // pointer: 0 for the picture's own colors
  int16_t turn;             // pointer: its angle in quarter degrees
};
static const uint8_t HIDDEN = 255;

struct Dot {
  int16_t x, y;
  uint8_t r, alpha;  // alpha 0 (not there) to 32
};

// The liquid of a fill. Heights are in 1/16 pixel, for a soft edge.
struct FillState {
  bool visible;
  uint16_t front, back;           // colors
  int16_t surface[SCREEN], rear[SCREEN];
  int16_t high, low;              // rows between which the surfaces lie
};

// Everything that is on the screen in one frame, besides the parts themselves.
struct SceneState {
  uint8_t backgrounds[SCREEN / 16];  // for each 16 rows: 4 * (0 for the usual one, or 1 + index) + look
  Dot dots[MAX_DOT_GROUPS][MAX_DOTS];
  FillState fill;
};

// Where every pixel of a bar lies, worked out once when the face loads. Doing that sum
// again for each redraw made a whole bar changing color freeze the picture for 64 ms.
struct ArcMap {
  uint32_t *cells;  // position along the sweep in 1/100 degree, plus 180 degrees, and coverage (0 to 32) above it
  int x0, y0, w, h;
};

// How many pixels at each end of a row lie outside the round screen.
INLINE int roundEdge(int y) {
  static uint8_t edges[SCREEN];
  static bool ready = false;
  if (!ready) {
    for (int k = 0; k < SCREEN; k++) {
      float d = k - 239.5f, half = 241.5f * 241.5f - d * d;
      int side = 240 - (int)ceilf(sqrtf(half > 0 ? half : 0));
      edges[k] = side < 0 ? 0 : side;
    }
    ready = true;
  }
  return edges[y];
}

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
    for (int i = 0; i < MAX_ELEMENTS; i++) {
      free(maps[i].cells);
      maps[i] = {};
      if (i < f->elementCount && f->elements[i].type == ARC) mapArc(f->elements[i], maps[i]);
    }
    memset(alertOn, 0, sizeof alertOn);
    for (float &s : shown) s = NAN;
    for (Fade &f : fades) f = {0, 0, 1e9f};
    numberAge = 1e9f;
    for (int i = 0; i < MAX_CHANNELS; i++) {
      held[i] = NAN;
      gaps[i] = 0;
    }
    // One gap for a channel, or two of its parts could change at different readings.
    for (int i = 0; i < f->elementCount; i++) {
      const Element &e = f->elements[i];
      widen(e.channel, e.show);
      widen(e.channel, e.looks);
      widen(e.channel, e.underLooks);
    }
    for (int i = 0; i < f->backgroundCount; i++) {
      widen(f->backgrounds[i].channel, f->backgrounds[i].show);
      widen(f->backgrounds[i].channel, f->backgrounds[i].looks);
    }
    widen(f->base.channel, f->base.looks);
    memset(showing, HIDDEN, sizeof showing);
    memset(wanted, 0, sizeof wanted);
    memset(&scene, 0, sizeof scene);
    for (PartState &p : wanted) memset(p.strips, HIDDEN, sizeof p.strips);
  }

  // Works out the next frame. `ms` is the time since the last one.
  // A second or more means a fresh start, so everything is shown at once.
  void update(const float *readings, float ms, bool night) {
    theme = night ? 1 : 0;
    clock += ms / 1000;
    allowance = ms >= 1000 ? 1 << 30 : room;
    bool limited = ms < 1000;
    bool newNumbers = (numberAge += ms) >= 100;  // digits changing faster are unreadable
    if (newNumbers) numberAge = 0;
    float follow = 1 - expf(-ms / 50);
    for (int i = 0; i < face->channelCount; i++) {
      const Channel &c = face->channels[i];
      float v = readings[c.source] * c.scale + c.offset;
      // Needles and bars glide. After missing data they start from the new reading.
      shown[i] = isnan(v) || isnan(shown[i]) ? v : shown[i] + (v - shown[i]) * follow;
      latest[i] = v;
      held[i] = hold(held[i], v, gaps[i]);
      if (newNumbers || isnan(v) || isnan(printed[i])) printed[i] = v;
    }
    placeBackground();
    for (int i = 0; i < face->elementCount; i++) place(i, ms);
    usedAll = limited && allowance <= 0;
  }

  // Tell it how long the last frame took to draw, out of the time there is for one.
  // Large pictures then change as fast as this gauge can manage without skipping frames.
  void pace(uint32_t tookUs, uint32_t frameUs) {
    if (!usedAll) return;  // the pictures were not what took the time
    if (tookUs > frameUs * 8 / 10) room -= room / 5;
    else if (tookUs < frameUs * 6 / 10) room += room / 8;
    if (room < 8000) room = 8000;
    if (room > 60000) room = 60000;  // a quarter of the screen, so a change of scene is not one long pause
  }

  void drawAll(uint16_t *out, int buffer) {
    for (int y = 0; y < SCREEN; y++) drawPiece(out, y, 0, SCREEN - 1);
    remember(buffer);
  }

  void drawChanges(uint16_t *out, int buffer);

  // Parts and backgrounds that show in a range all look at a held reading, which rises
  // only once the real one is `gap` above it, and falls with it at once. So neighbors
  // that share a limit swap there without flickering, and one of them is always there.
  static float hold(float held, float v, float gap) {
    if (isnan(v) || isnan(held)) return v;
    return fminf(fmaxf(held, v - gap), v);
  }
  static bool shows(const Show &s, float held) { return held >= s.from && held < s.to; }

 private:
  const Face *face = nullptr;
  double clock = 0;  // seconds
  // Large pictures change a few strips at a time, so a full-screen fire cannot hold up
  // the number. `room` is how many pixels of them may change in one frame.
  int room = 20000, allowance = 0;
  bool usedAll = false;
  uint8_t showing[MAX_ELEMENTS];  // the frame each sprite is changing to
  float held[MAX_CHANNELS], gaps[MAX_CHANNELS];
  void widen(int channel, const Show &s) {
    if (s.used && s.gap > gaps[channel]) gaps[channel] = s.gap;
  }
  void widen(int channel, const Looks &l) {
    for (int i = 0; i < l.count; i++) widen(channel, face->looks[l.first + i].when);
  }

  // Which colors a picture has now: 0 for its own, or 1 + the first look that fits.
  int lookNow(const Looks &l, int channel) const {
    for (int i = 0; i < l.count; i++)
      if (shows(face->looks[l.first + i].when, held[channel])) return i + 1;
    return 0;
  }
  const uint16_t *colorsOf(const ColorPicture &p, const Looks &l, int look) const {
    return look ? face->looks[l.first + look - 1].colors[theme] : p.colors[theme];
  }
  const Background &backgroundAt(int strip) const { return strip < 4 ? face->base : face->backgrounds[strip / 4 - 1]; }
  SceneState scene, shownScene[2];
  int theme = 0;
  float shown[MAX_CHANNELS], latest[MAX_CHANNELS], printed[MAX_CHANNELS];
  bool alertOn[MAX_ELEMENTS];
  float numberAge = 0;
  PartState drawn[2][MAX_ELEMENTS], wanted[MAX_ELEMENTS];
  uint16_t row[SCREEN];
  ArcMap maps[MAX_ELEMENTS] = {};

  // Position along the sweep in degrees, and how much of the pixel the bar covers if
  // it is lit there. Returns false outside the bar.
  static bool arcPixel(const Element &e, int x, int y, float &t, float &cover) {
    float dx = x - e.cx, dy = y - e.cy, d2 = dx * dx + dy * dy;
    float outer = (e.rOuter + 0.5f) * (e.rOuter + 0.5f), hole = e.rInner > 0.5f ? (e.rInner - 0.5f) * (e.rInner - 0.5f) : 0;
    if (d2 >= outer || d2 <= hole) return false;
    float sweep = fabsf(e.sweepDeg), wrap = sweep + (360 - sweep) / 2;
    t = fastAngle(dx, dy) - e.startDeg;
    if (e.sweepDeg < 0) t = -t;
    while (t < 0) t += 360;
    while (t >= 360) t -= 360;
    if (t > wrap) t -= 360;
    float r = sqrtf(d2), in = fminf(e.rOuter - r, r - e.rInner);
    if (e.segments && !e.marker) {
      float each = sweep / e.segments, at = t - floorf(t / each) * each - e.gap / 2;
      in = fminf(in, fminf(at, each - e.gap - at) * r * 0.01745329252f);
    }
    cover = in + 0.5f;
    return cover > 0;
  }

  // Leaves the map empty if memory is short. Then the sum is done for each redraw.
  static void mapArc(const Element &e, ArcMap &m) {
    float minX = 1e9f, minY = 1e9f, maxX = -1e9f, maxY = -1e9f, dir = e.sweepDeg < 0 ? -1 : 1;
    for (float a = -e.marker / 2; a <= fabsf(e.sweepDeg) + e.marker / 2 + 1; a += 1)
      for (float r : {e.rInner, e.rOuter}) {
        float g = (e.startDeg + dir * a) * 0.01745329252f, x = e.cx + r * cosf(g), y = e.cy + r * sinf(g);
        minX = fminf(minX, x);
        maxX = fmaxf(maxX, x);
        minY = fminf(minY, y);
        maxY = fmaxf(maxY, y);
      }
    int x0 = (int)fmaxf(minX - 3, 0), y0 = (int)fmaxf(minY - 3, 0);
    int x1 = (int)fminf(maxX + 3, SCREEN - 1), y1 = (int)fminf(maxY + 3, SCREEN - 1);
    if (x0 > x1 || y0 > y1) return;
    m = {nullptr, x0, y0, x1 - x0 + 1, y1 - y0 + 1};
    m.cells = (uint32_t *)malloc(m.w * m.h * sizeof(uint32_t));
    if (!m.cells) return;
    uint32_t *p = m.cells;
    for (int y = y0; y <= y1; y++)
      for (int x = x0; x <= x1; x++) {
        float t = 0, cover = 0;
        bool on = arcPixel(e, x, y, t, cover);
        *p++ = on ? (uint32_t)(fminf(cover, 1) * 32) << 16 | (uint32_t)((t + 180) * 100 + 0.5f) : 0;
      }
  }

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

  struct Fade {
    uint16_t from, to;
    float ms;  // since it began
  };
  Fade fades[MAX_ELEMENTS];

  // Moves to a new color in a few steps, because each step redraws the whole bar.
  static uint16_t fadeColor(Fade &f, uint16_t target, float ms) {
    const float STEP_MS = 50;
    const int STEPS = 5;
    int before = f.ms >= STEP_MS * STEPS ? STEPS : (int)(f.ms / STEP_MS);
    if (target != f.to) f = {blend565(f.from, f.to, before * 32 / STEPS), target, 0};
    f.ms += ms;
    int step = f.ms >= STEP_MS * STEPS ? STEPS : (int)(f.ms / STEP_MS);
    return blend565(f.from, f.to, step * 32 / STEPS);
  }

  bool flashOn(const Element &e) const {
    if (e.flash <= 0) return true;
    double turns = clock * e.flash;
    return turns - floor(turns) < 0.75;
  }

  // Changes the background strip by strip, like the sprites.
  void placeBackground() {
    int want = 0;
    for (int i = 0; i < face->backgroundCount; i++)
      if (shows(face->backgrounds[i].show, held[face->backgrounds[i].channel]) && !want) want = 4 * (i + 1);
    if (want || face->pictureBase) want += lookNow(backgroundAt(want).looks, backgroundAt(want).channel);
    for (uint8_t &strip : scene.backgrounds)
      if (strip != want && allowance > 0) {
        strip = want;
        allowance -= 16 * SCREEN;
      }
  }

  void placeSprite(const Element &e, PartState &s, float v, uint8_t &target) {
    int frame = HIDDEN;
    const ColorPicture &p = e.sprite;
    if (s.visible) {
      if (e.byValue) {
        float at = (v - e.frameFrom) / (e.frameTo - e.frameFrom) * p.frames;
        frame = at < 0 ? 0 : at >= p.frames ? p.frames - 1 : (int)at;
      } else {
        frame = (int)((int64_t)(clock * e.fps) % p.frames);
      }
      frame += 64 * lookNow(e.looks, e.channel);
    }
    int count = ((p.h << e.shift) + 15) / 16;
    if (e.travels) {
      // A moving picture changes as a whole, and only with its frames.
      double at = e.fps > 0 ? floor(clock * e.fps) / e.fps : clock;
      float share = (float)(fmod(at * 1000, e.travelMs) / e.travelMs);
      s.x = (int16_t)lroundf(e.x + (e.toX - e.x) * share);
      s.y = (int16_t)lroundf(e.y + (e.toY - e.y) * share);
      memset(s.strips, frame, count);
      return;
    }
    s.x = e.x;
    s.y = e.y;
    // Finishes one frame, from the top down, before starting the next. So there is never
    // more than one line where two frames meet.
    bool done = true;
    for (int k = 0; k < count && done; k++) done = s.strips[k] == target;
    if (done || frame == HIDDEN) target = frame;
    for (int k = 0; k < count && allowance > 0; k++) {
      if (s.strips[k] == target) continue;
      s.strips[k] = target;
      allowance -= 16 * p.w << e.shift;
    }
  }

  // Steady made-up numbers from 0 to 1, different for each dot.
  static float scatter(int i, int k) {
    uint32_t h = (i * 73856093u) ^ (k * 19349663u + 83492791u);
    h = (h ^ (h >> 13)) * 1274126177u;
    return ((h ^ (h >> 16)) & 0xFFFF) / 65536.0f;
  }
  static float turnOf(double t) { return (float)(t - floor(t)); }

  void placeDots(const Element &e, bool there, float surface) {
    if (!e.dots) return;
    for (int i = 0; i < e.dots; i++) {
      Dot &d = scene.dots[e.group][i];
      d.alpha = 0;
      if (!there) continue;
      float a = scatter(i, 1), b = scatter(i, 2), c = scatter(i, 3), size = scatter(i, 4);
      float sway = sinf(turnOf(clock * (e.motion == RISE ? 0.32 : 0.16) + b) * 6.2831853f);
      if (e.motion == FALL) {
        d.x = (int16_t)(c * SCREEN + sway * 10);
        d.y = (int16_t)(turnOf(a + clock * (18 + b * 26) / 520) * 520 - 20);
        d.r = (uint8_t)(2 + size * 3);
        d.alpha = 18;
      } else if (e.motion == BURST) {
        float p = turnOf(clock * (0.5 + a * 0.7) + b), angle = c * 6.2831853f;
        d.x = (int16_t)(e.cx + cosf(angle) * p * e.reach);
        d.y = (int16_t)(e.cy + sinf(angle) * p * e.reach);
        d.r = (uint8_t)(3 + size * 5);
        d.alpha = (uint8_t)((1 - p) * 32);
      } else if (e.motion == RAIN) {
        // r is the length. It leans one pixel in twelve, and falls the way it leans.
        float p = turnOf(a + clock * (1.5 + size * 0.5));
        d.r = (uint8_t)(18 + size * 14);
        d.x = (int16_t)(c * 540 - 10 - p * 45);
        d.y = (int16_t)(p * 540 - 40);
        d.alpha = (uint8_t)(13 + size * 14);
      } else if (e.motion == RIPPLE) {
        double turns = clock * 1.2 + a;
        int round = (int)((int64_t)floor(turns) & 1023);
        float p = turnOf(turns), angle = scatter(i + 50 * round, 5) * 6.2831853f, far = sqrtf(scatter(i + 50 * round, 6)) * 225;
        d.x = (int16_t)(e.cx + cosf(angle) * far);
        d.y = (int16_t)(e.cy + sinf(angle) * far);
        d.r = (uint8_t)(3 + p * 19);
        d.alpha = (uint8_t)((1 - p) * 30);
      } else {
        float p = turnOf(clock * (0.08 + a * 0.12) + b), y = SCREEN - p * (SCREEN - surface - 16);
        d.x = (int16_t)(60 + c * 360 + sway * 6);
        d.y = (int16_t)y;
        d.r = (uint8_t)(3 + size * 5);
        d.alpha = y > surface + 18 + e.wave ? 22 : 0;
      }
    }
  }

  void placeFill(const Element &e, const PartState &s, float at) {
    FillState &f = scene.fill;
    f.visible = s.visible;
    float level = e.bottom - at * (e.bottom - e.top);
    if (!s.visible) {
      placeDots(e, false, level);
      return;
    }
    f.front = s.color;
    f.back = blend565(0, s.color, 13);
    // Three waves, each a turning arrow that moves on by a fixed angle per column.
    struct Arrow {
      float c, s, stepC, stepS;
      Arrow(double start, float step) : c(cosf(start)), s(sinf(start)), stepC(cosf(step)), stepS(sinf(step)) {}
      float next() {
        float now = s;
        s = s * stepC + c * stepS;
        c = c * stepC - now * stepS;
        return now;
      }
    };
    const double TURN = 6.283185307179586;
    Arrow near(fmod(clock * 2.1 + 1, TURN), 0.018f), far(fmod(-clock * 1.6, TURN), 0.018f), both(fmod(-clock * 1.3, TURN), 0.035f);
    int high = 32767, low = -32768;
    for (int x = 0; x < SCREEN; x++) {
      float shared = level + both.next() * e.wave * 0.45f;
      int a = (int)((shared + near.next() * e.wave) * 16), b = (int)((shared + (far.next() - 1) * e.wave) * 16);
      f.surface[x] = a;
      f.rear[x] = b;
      int top = a < b ? a : b, bottom = a > b ? a : b;
      if (top < high) high = top;
      if (bottom > low) low = bottom;
    }
    f.high = high >> 4;
    f.low = (low >> 4) + 1;
    placeDots(e, true, level);
  }

  void place(int i, float ms) {
    const Element &e = face->elements[i];
    PartState &s = wanted[i];
    float v = latest[e.channel];
    bool none = isnan(v);
    bool there = !e.show.used || shows(e.show, held[e.channel]) || (none && e.type == NO_DATA);
    s.color = e.color.c[theme];
    float judged = e.type == NUMBER ? printed[e.channel] : v;
    s.whole = true;
    bool bands = e.type == ARC && e.warn == WARN_BANDS, past = e.type == ARC && (e.warn == WARN_PAST || bands);
    if (past) s.whole = false;
    if (!none)
      for (int z = 0; z < e.zoneCount; z++)
        if (judged >= e.zones[z].from && judged <= e.zones[z].to) {
          if (bands || (past && e.zones[z].from > e.min)) continue;  // blendArc() colors this part
          s.color = e.zones[z].color.c[theme];
          s.whole = true;
          break;
        }
    if (e.type == ARC && e.warn == WARN_FADE) s.color = fadeColor(fades[i], s.color, none ? 1e9f : ms);
    s.visible = there;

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
      s.visible = on && there && flashOn(e);
    } else if (e.type == NO_DATA) {
      s.visible = none;
    } else {
      s.visible = there && !none && flashOn(e);
      if (e.type == POINTER) placePointer(e, s);
      else if (e.type == SPRITE) placeSprite(e, s, v, showing[i]);
      else if (e.type == FILL) placeFill(e, s, none ? 0 : share(e, shown[e.channel]));
      else placeDots(e, s.visible, 0);
    }
  }

  void remember(int buffer) {
    memcpy(drawn[buffer], wanted, sizeof wanted);
    memcpy(&shownScene[buffer], &scene, sizeof scene);
  }

  // A turning picture is drawn pointing up. Its angle moves in quarter degrees, about a
  // pixel at the rim, so a reading that is nearly still costs nothing.
  void placePointer(const Element &e, PartState &s) {
    if (!s.visible) return;
    s.look = lookNow(e.looks, e.channel);
    s.underLook = lookNow(e.underLooks, e.channel);
    s.turn = (int16_t)lroundf((e.startDeg + 90 + e.sweepDeg * share(e, shown[e.channel])) * 4);
    float angle = s.turn * 0.00436332313f, c = cosf(angle), n = sinf(angle), size = 1 << e.shift;
    float x0 = -e.pivotX * size, y0 = -e.pivotY * size, x1 = x0 + e.sprite.w * size, y1 = y0 + e.sprite.h * size;
    const float X[4] = {x0, x1, x1, x0}, Y[4] = {y1, y1, y0, y0};
    float px[4], py[4];
    for (int i = 0; i < 4; i++) {
      px[i] = e.cx + X[i] * c - Y[i] * n;
      py[i] = e.cy + X[i] * n + Y[i] * c;
    }
    shapeOf(px, py, s.needle);
  }

  static void placeNeedle(const Element &e, float at, NeedleShape &n) {
    float angle = (e.startDeg + e.sweepDeg * at) * 0.01745329252f, c = cosf(angle), s = sinf(angle);
    float base = e.baseWidth / 2, tip = e.tipWidth / 2;
    float bx = e.cx - c * e.tail, by = e.cy - s * e.tail, tx = e.cx + c * e.length, ty = e.cy + s * e.length;
    float px[4] = {bx - s * base, tx - s * tip, tx + s * tip, bx + s * base};
    float py[4] = {by + c * base, ty + c * tip, ty - c * tip, by - c * base};
    shapeOf(px, py, n);
  }

  // The four edges of a shape, from its corners counterclockwise.
  static void shapeOf(const float *px, const float *py, NeedleShape &n) {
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

  void arcChanges(uint16_t *out, const Element &e, const ArcMap &map, const PartState &was, const PartState &now) {
    bool recolored = was.color != now.color || was.whole != now.whole;
    if (!recolored && was.from == now.from && was.to == now.to) return;
    bool sameColor = !recolored && !e.marker;
    if (sameColor) {
      // Only the part between the old and new end changed.
      arcBoxes(out, e, fminf(was.to, now.to), fmaxf(was.to, now.to));
    } else if (!e.marker && map.cells) {
      recolorArc(out, e, map, fminf(was.from, now.from), fmaxf(was.to, now.to));
    } else {
      if (was.to > was.from) arcBoxes(out, e, was.from, was.to);
      if (now.to > now.from) arcBoxes(out, e, now.from, now.to);
    }
  }

  // Redraws a whole bar in a new color, touching only the pixels in it.
  void recolorArc(uint16_t *out, const Element &e, const ArcMap &m, float from, float to);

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

  // Redraws all of a part that has just come or gone.
  void drawWhole(uint16_t *out, const Element &e, const PartState &s) {
    if (e.type == NEEDLE || e.type == ARC) {
      float r = e.type == ARC ? e.rOuter : fmaxf(fmaxf(e.length, e.tail), e.capR);
      r += 2 + (e.type == ARC ? 0 : e.baseWidth);
      drawBox(out, (int)(e.cx - r), (int)(e.cy - r), (int)(e.cx + r), (int)(e.cy + r));
    } else if (e.type == NUMBER) {
      drawBox(out, s.x0 - e.pad, e.y - e.pad, s.x1 + e.pad, e.y + e.font.mask.h - 1 + e.pad);
    } else if (e.type == ALERT || e.type == NO_DATA) {
      drawBox(out, e.x - e.pad, e.y - e.pad, e.x + e.image.w - 1 + e.pad, e.y + e.image.h - 1 + e.pad);
    }
  }

  void shapeChanges(uint16_t *out, const NeedleShape *was, const NeedleShape *now);
  void blendPointer(const Element &e, const PartState &s, int y, int x0, int x1);
  void spriteChanges(uint16_t *out, const Element &e, const PartState &was, const PartState &now);
  void fillChanges(uint16_t *out, const FillState &was, const FillState &now);
  void dotChanges(uint16_t *out, Motion motion, const Dot *was, const Dot *now, int count);
  void blendSprite(const Element &e, const PartState &s, int y, int x0, int x1);
  void blendFill(const FillState &f, int y, int x0, int x1);
  void blendDots(Motion motion, const Dot *dots, int count, uint16_t color, int y, int x0, int x1);
  void backgroundRow(int y, int x0, int x1);

  void drawBox(uint16_t *out, int x0, int y0, int x1, int y1) {
    if (y0 < 0) y0 = 0;
    if (y1 >= SCREEN) y1 = SCREEN - 1;
    for (int y = y0; y <= y1; y++) drawPiece(out, y, x0, x1);
  }

  // ---------- building one piece of a row ----------

  void drawPiece(uint16_t *out, int y, int x0, int x1);

  void blendNeedle(const NeedleShape &n, uint16_t color, int y, int x0, int x1);

  void blendDisc(float cx, float cy, float r, uint16_t color, int y, int x0, int x1);

  void blendArc(const Element &e, const ArcMap &m, const PartState &s, int y, int x0, int x1);

  // Draws columns [from, from+width) of a 4-bit picture with its left edge at `left`.
  uint16_t zoneColorAt(const Element &e, int x, float dy, float t, float near, uint16_t base) const;
  void blendMask(const Mask &m, int from, int width, int left, int line, uint16_t color, int x0, int x1);

  void blendNumber(const Element &e, const PartState &s, int y, int x0, int x1);
};

// These run many times a frame, so they are kept in internal memory. The compiler
// only allows that for functions written outside the class.

void IRAM_ATTR FaceDrawer::drawChanges(uint16_t *out, int buffer) {
  const SceneState &before = shownScene[buffer];
  for (int k = 0; k < SCREEN / 16; k++)
    if (before.backgrounds[k] != scene.backgrounds[k]) drawBox(out, 0, k * 16, SCREEN - 1, k * 16 + 15);
  for (int i = 0; i < face->elementCount; i++) {
    const Element &e = face->elements[i];
    const PartState &was = drawn[buffer][i], &now = wanted[i];
    if (e.type == SPRITE) spriteChanges(out, e, was, now);
    else if (e.type == POINTER) {
      if (was.visible == now.visible && (!now.visible || (was.turn == now.turn && was.look == now.look && was.underLook == now.underLook))) continue;
      shapeChanges(out, was.visible ? &was.needle : nullptr, now.visible ? &now.needle : nullptr);
    }
    else if (e.type == FILL) {
      fillChanges(out, before.fill, scene.fill);
      if (e.dots) dotChanges(out, e.motion, before.dots[e.group], scene.dots[e.group], e.dots);
    } else if (e.type == PARTICLES) {
      if (e.dots) dotChanges(out, e.motion, before.dots[e.group], scene.dots[e.group], e.dots);
    } else if (was.visible != now.visible) {
      if (was.visible) drawWhole(out, e, was);
      if (now.visible) drawWhole(out, e, now);
    } else if (!now.visible) {
      continue;
    } else if (e.type == NEEDLE) {
      needleChanges(out, e, was, now);
    } else if (e.type == ARC) {
      arcChanges(out, e, maps[i], was, now);
    } else if (e.type == NUMBER) {
      if (was.color != now.color || strcmp(was.text, now.text)) {
        PartState both = now;
        if (was.x0 < both.x0) both.x0 = was.x0;
        if (was.x1 > both.x1) both.x1 = was.x1;
        drawWhole(out, e, both);
      }
    } else if (was.color != now.color) {
      drawWhole(out, e, now);
    }
  }
  remember(buffer);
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
  if (was.color != now.color || memcmp(&was.needle, &now.needle, sizeof now.needle)) shapeChanges(out, &was.needle, &now.needle);
}

// Redraws where a shape was and where it is now. Either can be missing.
void IRAM_ATTR FaceDrawer::shapeChanges(uint16_t *out, const NeedleShape *was, const NeedleShape *now) {
  if (!was) was = now;
  if (!now) now = was;
  int y0 = was->y0 < now->y0 ? was->y0 : now->y0, y1 = was->y1 > now->y1 ? was->y1 : now->y1;
  for (int y = y0; y <= y1; y++) {
    Span a = needleSpan(*was, y), b = needleSpan(*now, y);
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
  // Nothing outside the round screen is ever seen.
  int side = roundEdge(y);
  if (x0 < side) x0 = side;
  if (x1 >= SCREEN - side) x1 = SCREEN - 1 - side;
  if (x0 > x1) return;
  size_t bytes = (x1 - x0 + 1) * 2;
  pixels += x1 - x0 + 1;
  backgroundRow(y, x0, x1);
  for (int i = 0; i < face->elementCount; i++) {
    const Element &e = face->elements[i];
    const PartState &s = wanted[i];
    if (e.type == SPRITE) {
      blendSprite(e, s, y, x0, x1);
    } else if (e.type == POINTER) {
      if (s.visible) blendPointer(e, s, y, x0, x1);
    } else if (e.type == PARTICLES) {
      if (s.visible && e.dots) blendDots(e.motion, scene.dots[e.group], e.dots, s.color, y, x0, x1);
    } else if (!s.visible) {
      continue;
    } else if (e.type == FILL) {
      blendFill(scene.fill, y, x0, x1);
      if (e.dots) blendDots(e.motion, scene.dots[e.group], e.dots, blend565(s.color, 0xFFFF, 11), y, x0, x1);
    } else if (e.type == NEEDLE) {
      blendNeedle(s.needle, s.color, y, x0, x1);
      if (e.capR > 0) blendDisc(e.cx, e.cy, e.capR, e.capColor.c[theme], y, x0, x1);
      if (e.capInnerR > 0) blendDisc(e.cx, e.cy, e.capInnerR, e.capInnerColor.c[theme], y, x0, x1);
    } else if (e.type == ARC) {
      blendArc(e, maps[i], s, y, x0, x1);
    } else if (e.type == NUMBER) {
      blendNumber(e, s, y, x0, x1);
    } else {
      if (e.pad) blendMask(e.outlineImage, 0, e.outlineImage.w, e.x - e.pad, y - e.y + e.pad, e.outlineColor.c[theme], x0, x1);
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

void IRAM_ATTR FaceDrawer::blendArc(const Element &e, const ArcMap &m, const PartState &s, int y, int x0, int x1) {
  if (s.to <= s.from) return;
  float dy = y - e.cy, reach = e.rOuter + 1;
  if (dy < -reach || dy > reach) return;
  if (x0 < e.cx - reach) x0 = (int)(e.cx - reach);
  if (x1 > e.cx + reach) x1 = (int)(e.cx + reach);
  const uint32_t *cells = nullptr;
  if (m.cells) {
    if (y < m.y0 || y >= m.y0 + m.h) return;
    if (x0 < m.x0) x0 = m.x0;
    if (x1 >= m.x0 + m.w) x1 = m.x0 + m.w - 1;
    cells = m.cells + (y - m.y0) * m.w - m.x0;
  }
  // Only pixels this close to an end of the lit part need the exact distance to it.
  float near = 60 / (e.rInner > 1 ? e.rInner : 1);
  int from = (int)((s.from + 180) * 100), to = (int)((s.to + 180) * 100), margin = (int)(near * 100) + 1;
  for (int x = x0; x <= x1; x++) {
    int at, alpha;
    if (cells) {
      uint32_t c = cells[x];
      alpha = c >> 16;
      at = c & 0xFFFF;
      if (!alpha) continue;
    } else {
      float t, cover;
      if (!arcPixel(e, x, y, t, cover)) continue;
      alpha = cover >= 1 ? 32 : (int)(cover * 32);
      at = (int)((t + 180) * 100 + 0.5f);
    }
    if (at < from - margin || at > to + margin) continue;
    if (at < from + margin || at > to - margin) {
      float dx = x - e.cx, t = at * 0.01f - 180, end = fminf(t - s.from, s.to - t);
      int soft = (int)((end * sqrtf(dx * dx + dy * dy) * 0.01745329252f + 0.5f) * 32);
      if (soft < alpha) alpha = soft;
    }
    uint16_t color = s.color;
    if (!s.whole) color = zoneColorAt(e, x, dy, at * 0.01f - 180, near, color);
    if (alpha >= 32) row[x] = color;
    else if (alpha > 0) row[x] = blend565(row[x], color, alpha);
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
  // The outlines of all digits first, so none covers the digit beside it.
  for (int pad : {e.pad, 0}) {
    if (e.pad && !pad && (y < e.y || y >= e.y + e.font.mask.h)) return;
    const DigitFont &f = pad ? e.outlineFont : e.font;
    int line = y - e.y + pad;
    if (line >= 0 && line < f.mask.h && s.x0 - pad <= x1 && s.x1 + pad >= x0) {
      int left = s.x0;
      for (const char *p = s.text; *p; p++) {
        int g = glyph(f, *p);
        if (g < 0) continue;
        blendMask(f.mask, f.x[g], f.w[g], left - pad, line, pad ? e.outlineColor.c[theme] : s.color, x0, x1);
        left += f.w[g] - 2 * pad;
      }
    }
    if (!e.pad) return;
  }
}

void IRAM_ATTR FaceDrawer::recolorArc(uint16_t *out, const Element &e, const ArcMap &m, float from, float to) {
  if (to <= from) return;
  int margin = (int)(6000 / (e.rInner > 1 ? e.rInner : 1)) + 1;
  int lo = (int)((from + 180) * 100) - margin, hi = (int)((to + 180) * 100) + margin;
  float hole = e.rInner > 2 ? (e.rInner - 2) * (e.rInner - 2) : 0, edge = (e.rOuter + 2) * (e.rOuter + 2);
  for (int y = m.y0; y < m.y0 + m.h; y++) {
    float dy = y - e.cy, reach = edge - dy * dy, gap = hole - dy * dy;
    if (reach <= 0) continue;
    reach = sqrtf(reach);
    gap = gap > 0 ? sqrtf(gap) : 0;
    // Each row crosses the ring once on the left and once on the right.
    int ends[2][2] = {{(int)(e.cx - reach), (int)(e.cx - gap) + 1}, {(int)(e.cx + gap), (int)(e.cx + reach) + 1}};
    if (gap == 0) {
      ends[0][1] = ends[1][1];
      ends[1][0] = ends[1][1] + 1;
    }
    const uint32_t *cells = m.cells + (y - m.y0) * m.w - m.x0;
    for (auto &span : ends) {
      int x0 = span[0] < m.x0 ? m.x0 : span[0], x1 = span[1] >= m.x0 + m.w ? m.x0 + m.w - 1 : span[1];
      auto lit = [&](int x) {
        int at = cells[x] & 0xFFFF;
        return cells[x] && at >= lo && at <= hi;
      };
      while (x0 <= x1 && !lit(x0)) x0++;
      while (x0 <= x1 && !lit(x1)) x1--;
      drawPiece(out, y, x0, x1);
    }
  }
}

// The color of a bar `t` degrees along it. Two zones that meet blend into each other,
// without the bar's own color showing between them.
uint16_t IRAM_ATTR FaceDrawer::zoneColorAt(const Element &e, int x, float dy, float t, float near, uint16_t base) const {
  uint16_t first = 0;
  float firstShare = 0;
  for (int z = 0; z < e.zoneCount; z++) {
    float a = t - e.pastFrom[z], b = e.pastTo[z] - t;
    if (a < -near || b < -near || e.pastTo[z] <= e.pastFrom[z]) continue;
    uint16_t color = e.zones[z].color.c[theme];
    float dx = x - e.cx;
    float share = a > near && b > near ? 1 : fminf(a, b) * sqrtf(dx * dx + dy * dy) * 0.01745329252f + 0.5f;
    if (share <= 0) continue;
    if (share >= 1) {
      base = color;
      break;
    }
    if (firstShare > 0) {
      base = blend565(base, color, (int)(fminf(share / (1 - firstShare), 1) * 32));
      break;
    }
    first = color;
    firstShare = share;
  }
  return firstShare > 0 ? blend565(base, first, (int)(firstShare * 32)) : base;
}

// ---------- backgrounds, sprites, liquid and particles ----------

void IRAM_ATTR FaceDrawer::backgroundRow(int y, int x0, int x1) {
  int which = scene.backgrounds[y / 16];
  if (which < 4 && !face->pictureBase) {
    memcpy(row + x0, face->background[theme] + y * SCREEN + x0, (x1 - x0 + 1) * 2);
    return;
  }
  const Background &b = backgroundAt(which);
  const ColorPicture &p = b.picture;
  const uint8_t *src = p.data + y * p.rowBytes;
  const uint16_t *colors = colorsOf(p, b.looks, which & 3);
  for (int x = x0; x <= x1; x++) row[x] = colors[x & 1 ? src[x >> 1] & 15 : src[x >> 1] >> 4];
}

void IRAM_ATTR FaceDrawer::blendSprite(const Element &e, const PartState &s, int y, int x0, int x1) {
  const ColorPicture &p = e.sprite;
  int line = y - s.y;
  if (line < 0 || line >= p.h << e.shift) return;
  int frame = s.strips[line / 16];
  if (frame == HIDDEN) return;
  int look = frame >> 6;
  frame &= 63;
  int left = s.x, right = left + (p.w << e.shift) - 1;
  if (x0 < left) x0 = left;
  if (x1 > right) x1 = right;
  const uint8_t *src = p.data + (frame * p.h + (line >> e.shift)) * p.rowBytes;
  const uint16_t *colors = colorsOf(p, e.looks, look);
  uint32_t clear = p.clear;
  int shift = e.shift;
  for (int x = x0; x <= x1; x++) {
    int at = (x - left) >> shift;
    int c = at & 1 ? src[at >> 1] & 15 : src[at >> 1] >> 4;
    if (!(clear >> c & 1)) row[x] = colors[c];
  }
}

void IRAM_ATTR FaceDrawer::spriteChanges(uint16_t *out, const Element &e, const PartState &was, const PartState &now) {
  const ColorPicture &p = e.sprite;
  int width = p.w << e.shift, height = p.h << e.shift, count = (height + 15) / 16;
  if (was.x != now.x || was.y != now.y) {
    bool before = was.strips[0] != HIDDEN, after = now.strips[0] != HIDDEN;
    int x0 = was.x < now.x ? was.x : now.x, x1 = (was.x > now.x ? was.x : now.x) + width - 1;
    int y0 = was.y < now.y ? was.y : now.y, y1 = (was.y > now.y ? was.y : now.y) + height - 1;
    if (before && after && x1 - x0 < width * 2 && y1 - y0 < height * 2) {
      drawBox(out, x0, y0, x1, y1);
    } else {
      if (before) drawBox(out, was.x, was.y, was.x + width - 1, was.y + height - 1);
      if (after) drawBox(out, now.x, now.y, now.x + width - 1, now.y + height - 1);
    }
    return;
  }
  for (int k = 0; k < count; k++) {
    int a = was.strips[k], b = now.strips[k];
    if (a == b) continue;
    int from = k * 16, to = from + 15 < height ? from + 15 : height - 1;
    if (a == HIDDEN || b == HIDDEN || a >> 6 != b >> 6) {
      drawBox(out, now.x, now.y + from, now.x + width - 1, now.y + to);
      continue;
    }
    a &= 63;
    b &= 63;
    // Only the piece of each row that differs between the two frames.
    for (int line = from; line <= to; line += 1 << e.shift) {
      const uint8_t *p0 = p.data + (a * p.h + (line >> e.shift)) * p.rowBytes, *p1 = p0 + (b - a) * p.h * p.rowBytes;
      int first = 0, last = p.rowBytes - 1;
      while (first <= last && p0[first] == p1[first]) first++;
      while (last > first && p0[last] == p1[last]) last--;
      if (first > last) continue;
      int x0 = now.x + (first * 2 << e.shift), x1 = now.x + ((last * 2 + 2) << e.shift) - 1;
      if (x1 > now.x + width - 1) x1 = now.x + width - 1;
      drawBox(out, x0, now.y + line, x1, now.y + line + (1 << e.shift) - 1);
    }
  }
}

// How much of pixel row y lies under a surface, 0 to 16.
INLINE int under(int y, int surface) {
  int d = (y + 1) * 16 - surface;
  return d < 0 ? 0 : d > 16 ? 16 : d;
}

void IRAM_ATTR FaceDrawer::blendFill(const FillState &f, int y, int x0, int x1) {
  if (!f.visible || y < f.high) return;
  if (y > f.low) {
    for (int x = x0; x <= x1; x++) row[x] = f.front;
    return;
  }
  for (int x = x0; x <= x1; x++) {
    int front = under(y, f.surface[x]);
    if (front == 16) {
      row[x] = f.front;
      continue;
    }
    int back = under(y, f.rear[x]);
    if (back) row[x] = back == 16 ? f.back : blend565(row[x], f.back, back * 2);
    if (front) row[x] = blend565(row[x], f.front, front * 2);
  }
}

void IRAM_ATTR FaceDrawer::fillChanges(uint16_t *out, const FillState &was, const FillState &now) {
  if (!was.visible && !now.visible) return;
  int y0 = SCREEN, y1 = -1;
  for (const FillState *f : {&was, &now}) {
    if (!f->visible) continue;
    if (f->high < y0) y0 = f->high;
    if (f->low > y1) y1 = f->low;
  }
  if (y0 < 0) y0 = 0;
  if (was.visible != now.visible || was.front != now.front) {
    drawBox(out, 0, y0, SCREEN - 1, SCREEN - 1);
    return;
  }
  if (y1 >= SCREEN) y1 = SCREEN - 1;
  for (int y = y0; y <= y1; y++) {
    int start = -1, end = -1;
    for (int x = roundEdge(y), stop = SCREEN - x; x < stop; x++) {
      if (under(y, was.surface[x]) == under(y, now.surface[x]) &&
          (under(y, was.rear[x]) == under(y, now.rear[x]) || under(y, now.surface[x]) == 16))
        continue;
      if (start >= 0 && x - end > 12) {
        drawPiece(out, y, start, end);
        start = -1;
      }
      if (start < 0) start = x;
      end = x;
    }
    if (start >= 0) drawPiece(out, y, start, end);
  }
}

void IRAM_ATTR FaceDrawer::blendDots(Motion motion, const Dot *dots, int count, uint16_t color, int y, int x0, int x1) {
  for (int i = 0; i < count; i++) {
    const Dot &d = dots[i];
    int dy = y - d.y, r = d.r;
    if (!d.alpha || dy > r) continue;
    if (motion == RAIN) {
      if (dy < 0) continue;
      int x = d.x - dy / 12;
      for (int k = x; k < x + 2; k++)
        if (k >= x0 && k <= x1) row[k] = blend565(row[k], color, d.alpha);
      continue;
    }
    if (dy < -r || d.x - r > x1 || d.x + r < x0) continue;
    int from = d.x - r > x0 ? d.x - r : x0, to = d.x + r < x1 ? d.x + r : x1, rest = r * r + r - dy * dy;
    int hole = motion == RIPPLE ? r * 2 * 3 : 1 << 30;  // a ring 3 pixels wide
    for (int x = from; x <= to; x++) {
      int left = rest - (x - d.x) * (x - d.x);
      if (left > hole) continue;
      if (left > r) row[x] = blend565(row[x], color, d.alpha);
      else if (left > 0) row[x] = blend565(row[x], color, d.alpha >> 1);
    }
  }
}

void IRAM_ATTR FaceDrawer::dotChanges(uint16_t *out, Motion motion, const Dot *was, const Dot *now, int count) {
  for (int i = 0; i < count; i++) {
    const Dot &a = was[i], &b = now[i];
    if (a.x == b.x && a.y == b.y && a.r == b.r && a.alpha == b.alpha) continue;
    if (motion == RAIN) {
      if (a.alpha) drawBox(out, a.x - a.r / 12, a.y, a.x + 1, a.y + a.r);
      if (b.alpha) drawBox(out, b.x - b.r / 12, b.y, b.x + 1, b.y + b.r);
      continue;
    }
    int far = abs(a.x - b.x) > abs(a.y - b.y) ? abs(a.x - b.x) : abs(a.y - b.y);
    if (a.alpha && b.alpha && far < 12) {
      int r = a.r > b.r ? a.r : b.r;
      drawBox(out, (a.x < b.x ? a.x : b.x) - r, (a.y < b.y ? a.y : b.y) - r, (a.x > b.x ? a.x : b.x) + r, (a.y > b.y ? a.y : b.y) + r);
    } else {
      if (a.alpha) drawBox(out, a.x - a.r, a.y - a.r, a.x + a.r, a.y + a.r);
      if (b.alpha) drawBox(out, b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r);
    }
  }
}

// Each screen pixel looks at four places in the turned picture. Where they differ, their
// average gives a soft edge.
void IRAM_ATTR FaceDrawer::blendPointer(const Element &e, const PartState &s, int y, int x0, int x1) {
  Span span = needleSpan(s.needle, y);
  if (x0 < span.x0) x0 = span.x0;
  if (x1 > span.x1) x1 = span.x1;
  if (x0 > x1) return;
  const ColorPicture &p = e.sprite;
  const uint16_t *colors = colorsOf(p, e.looks, s.look);
  float angle = s.turn * 0.00436332313f, scale = 65536.0f / (1 << e.shift);
  int32_t c = (int32_t)(cosf(angle) * scale), n = (int32_t)(sinf(angle) * scale);
  // Counted from the left edge of the screen, so a pixel looks the same wherever the piece starts.
  float dx = -e.cx, dy = y - e.cy;
  int32_t u = (int32_t)((dx * cosf(angle) + dy * sinf(angle)) * scale + e.pivotX * 65536) + c * x0;
  int32_t v = (int32_t)((dy * cosf(angle) - dx * sinf(angle)) * scale + e.pivotY * 65536) - n * x0;
  const int32_t su[4] = {(-c - n) / 4, (c - n) / 4, (-c + n) / 4, (c + n) / 4};
  const int32_t sv[4] = {(-c + n) / 4, (-c - n) / 4, (c + n) / 4, (c - n) / 4};

  const uint8_t *under = nullptr;
  const uint16_t *underColors = nullptr;
  int underLine = y - e.underY;
  if (e.reveals && underLine >= 0 && underLine < e.under.h) {
    under = e.under.data + underLine * e.under.rowBytes;
    underColors = colorsOf(e.under, e.underLooks, s.underLook);
  }
  for (int x = x0; x <= x1; x++, u += c, v -= n) {
    int first = -1, solid = 0;
    bool same = true;
    uint32_t red = 0, green = 0, blue = 0;
    for (int k = 0; k < 4; k++) {
      uint32_t a = (uint32_t)((u + su[k]) >> 16), b = (uint32_t)((v + sv[k]) >> 16);
      if (a >= (uint32_t)p.w || b >= (uint32_t)p.h) continue;
      uint8_t pair = p.data[b * p.rowBytes + (a >> 1)];
      int i = a & 1 ? pair & 15 : pair >> 4;
      if (p.clear >> i & 1) continue;
      solid++;
      if (first < 0) first = i;
      else if (i != first) same = false;
      uint16_t color = colors[i];
      red += color >> 11;
      green += color >> 5 & 63;
      blue += color & 31;
    }
    if (!solid) continue;
    uint16_t color = same ? colors[first] : (uint16_t)(red / solid << 11 | green / solid << 5 | blue / solid);
    int at = x - e.underX;
    if (under && at >= 0 && at < e.under.w) {
      int i = at & 1 ? under[at >> 1] & 15 : under[at >> 1] >> 4;
      if (!(e.under.clear >> i & 1)) color = underColors[i];
    }
    row[x] = solid == 4 ? color : blend565(row[x], color, solid * 8);
  }
}
