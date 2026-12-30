// Animated faces: a ready-made animation that follows one reading through
// stages, such as cold, warming up and too hot. This file has the types and
// the timing. The pictures are code, in gallery-animated.ts, so saved faces and
// the repo hold no picture files. The gauge's rules are in firmware/README.md,
// "Animated faces".
import type { FontId } from './fonts.ts'
import type { Palette, Reading, Theme } from './scene.ts'
import type { Tints } from './tints.ts'
import type { UsualId } from './sources.ts'

/** A color for day and one for night. */
export type Pair = readonly [day: string, night: string]
/** A color that can follow one of the animation's `tints`. The first two are what it is with the original colors.
 * - a tint: a shade of it, as much darker or lighter as it is now
 * - two tints: halfway between them, for soft edges
 * - `on` a tint: it turns dark or light to stay readable on it
 * Without one, the color never changes. */
export type Shade = readonly [day: string, night: string, tint?: string | readonly [string, string] | { on: string }]
/** The color of the big number, which the user can change like on any face. */
export type NumberShade = Shade | 'number'

/** A small picture, or the frames of a moving one. */
export interface Art {
  /** Size of one frame. Each of its pixels covers `scale` pixels of the 480x480 screen, with hard edges. */
  w: number
  h: number
  /** 1 to 63. */
  frames: number
  scale: 1 | 2 | 4
  /** 1 to 15 colors, or 16 when `solid`. Draw with the day colors; night swaps them. Every pixel takes the nearest one. */
  colors: Shade[]
  /** Stand-in colors to draw with, one for each of `colors`, for when two of those are the same.
   * Each pixel then takes the one that covers most of it, so use only these exact colors. */
  keys?: string[]
  /** Set by tints.ts on a copy in other colors: the picture it was drawn from. */
  base?: Art
  /** Color numbers that are there already, in place of `draw`. */
  ready?: () => Uint8Array
  /** No see-through pixels. Needed for a backdrop, which is 480x480 at scale 1. */
  solid?: boolean
  /** Draws a frame in screen pixels: the area is `w * scale` by `h * scale`, from the top left. It must not use random numbers. */
  draw: (ctx: CanvasRenderingContext2D, frame: number) => void
}

/** When a part is there: from `from`, up to but not including `to`. See `hold` for `gap`, which is the same all over a face. */
export interface Show { from?: number; to?: number; gap: number }

/** Other colors for a picture while the reading is in a range, in the order of its own. At most 3 a picture. The first that fits is used. */
export interface Look { show: Show; colors: Shade[] }
interface Looks { looks?: Look[] }

interface Common { show?: Show; /** Times a second, at most 2. */ flash?: number }
interface Outline { outline?: number }
export type Motion = 'fall' | 'burst' | 'rain' | 'ripple'
export type AnimatedPart = Common & (
  /** Takes the place of the plain face color. The first that is there wins. At most 4. */
  | ({ type: 'backdrop'; art: Art; show: Show } & Looks)
  /** The picture behind everything, also without data. A solid 480x480. Without one, the background is the color `face`. */
  | ({ type: 'base'; art: Art } & Looks)
  /** `x` and `y` are the top left. `through` picks the frame by the reading instead of the time. */
  | ({ type: 'sprite'; art: Art; x: number; y: number; fps?: number; through?: { from: number; to: number }; travel?: { x: number; y: number; seconds: number } } & Looks)
  /** A picture that turns with the reading. It is drawn pointing up, at scale 1 or 2. `pivot` is the point in it that stays at `x`, `y`.
   * `start` and `sweep` are degrees clockwise from the right. `reveal` stays still, and shows only where the turning picture is. */
  | ({ type: 'pointer'; art: Art; x: number; y: number; pivot: { x: number; y: number }; min: number; max: number; start: number; sweep: number
      reveal?: { art: Art; x: number; y: number } & Looks } & Looks)
  /** A liquid, full at `top` and empty at `bottom`. One a face. `warn` is its color past a warning limit. */
  | { type: 'fill'; top: number; bottom: number; wave: number; bubbles: number; color: Shade; warn: Shade }
  /** Snow, sparks from a point, rain, or rings on water. At most 48 each, but only about 10 rings, and 3 groups a face with the
   * bubbles. Sparks go as far as `reach`. */
  | { type: 'particles'; motion: Motion; count: number; color: Shade; x?: number; y?: number; reach?: number }
  /** The reading. `x` and `y` are the center, as for the words. With `warns` it takes the color `warn` past a limit. */
  | ({ type: 'number'; x: number; y: number; size: number; warns?: boolean } & Outline)
  /** Words that are there whenever `show` says so. */
  | ({ type: 'label'; text: string; x: number; y: number; size: number; color: NumberShade } & Outline)
  /** Words for a warning limit the user can change. */
  | ({ type: 'warning'; at: 'high' | 'low'; text: string; x: number; y: number; size: number; color: Shade } & Outline)
  /** Shown while the sensor does not answer. Every animation needs one. */
  | ({ type: 'nodata'; text: string; x: number; y: number; size: number; color: Shade } & Outline)
)

export interface AnimationTools {
  /** The `show` for one stage, or from one to another. Neighbors never show together or leave a hole. */
  stage: (first: number, last?: number) => Show
  /** Where a stage begins, in the unit on screen. */
  start: (stage: number) => number
  /** The unit on screen. */
  unit: string
  /** A picture that depends on the unit, such as one with numbers in it. It is made once for each unit. */
  picture: (key: string, make: () => Art) => Art
  /** The face's gap, for a `show` written by hand. Going up, everything changes this much later. */
  gap: number
  /** A value of the reading's base unit (such as °C) in the unit on screen. */
  value: (base: number) => number
}

export interface Animation {
  id: string
  name: string
  about: string
  source: UsualId
  font: FontId
  /** `face` is behind everything, and `number` is the big number. The user can change both. */
  colors: Record<Theme, Palette>
  /** The other colors the user can change, in the order they are listed. `outline` is the edge around numbers and words. */
  tints: Record<string, { name: string; day: string; night: string }>
  /** Lowest and highest reading, in the base unit. A liquid is empty and full there. */
  range: [low: number, high: number]
  /** In order. `from` is where each begins, in the reading's base unit. The first has none. */
  stages: { name: string; from?: number }[]
  /** How far a reading must turn back before a stage ends again, in the base unit's size. */
  gap: number
  /** The reading in its still picture, in the base unit. */
  still: number
  build: (t: AnimationTools) => AnimatedPart[]
}

/** What a saved face keeps. */
export interface AnimatedFace {
  id: string
  reading: Reading
  /** Where each stage after the first begins, in the reading's unit. */
  starts: number[]
  /** Only the colors the user changed. */
  tints: Tints
}

/** The reading that decides what is there. It rises only once the real one is `gap` above it, and falls
 * with it at once. So a small wobble changes nothing, and neighbors always look at the same number. */
export const hold = (held: number | null, v: number | null, gap: number): number | null =>
  v === null || held === null ? v : Math.min(Math.max(held, v - gap), v)

/** Neighbors share a number: it is the end of one and the beginning of the other. */
export const isThere = (s: Show | undefined, held: number | null): boolean =>
  !s || (held !== null && held >= (s.from ?? -Infinity) && held < (s.to ?? Infinity))

export const stageShow = (starts: number[], gap: number, first: number, last = first): Show => ({
  ...(first > 0 ? { from: starts[first - 1] } : {}), ...(last < starts.length ? { to: starts[last] } : {}), gap,
})

/** Why these starts cannot work, or null. */
export function startsError(starts: number[], gap: number, r: { min: number; max: number }): string | null {
  if (starts.some((v) => !Number.isFinite(v))) return 'Enter a number.'
  if (starts.some((v) => v <= r.min || v >= r.max)) return `Choose a number between ${r.min} and ${r.max}.`
  if (starts.some((v, i) => i > 0 && v < starts[i - 1] + gap * 3)) return 'Each stage must begin a little above the one before it.'
  return null
}

// ---- Movement, the same sums as firmware/gauge/draw.h ----

/** Steady made-up numbers from 0 to 1, different for each dot. */
export function scatter(i: number, k: number): number {
  let h = (Math.imul(i, 73856093) ^ (Math.imul(k, 19349663) + 83492791)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return ((h ^ (h >>> 16)) & 0xffff) / 65536
}
const turn = (t: number) => t - Math.floor(t)
const round = Math.trunc

/** For rain, `r` is the length of the streak. */
export interface Dot { x: number; y: number; r: number; alpha: number }

export function dotsAt(motion: Motion | 'rise', count: number, time: number, cx: number, cy: number, { surface = 0, wave = 0, reach = 300 } = {}): Dot[] {
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c, size] = [1, 2, 3, 4].map((k) => scatter(i, k))
    const sway = Math.sin(turn(time * (motion === 'rise' ? 0.32 : 0.16) + b) * Math.PI * 2)
    if (motion === 'fall') return { x: round(c * 480 + sway * 10), y: round(turn(a + (time * (18 + b * 26)) / 520) * 520 - 20), r: round(2 + size * 3), alpha: 18 / 32 }
    if (motion === 'burst') {
      const p = turn(time * (0.5 + a * 0.7) + b), angle = c * Math.PI * 2
      return { x: round(cx + Math.cos(angle) * p * reach), y: round(cy + Math.sin(angle) * p * reach), r: round(3 + size * 5), alpha: round((1 - p) * 32) / 32 }
    }
    if (motion === 'rain') {
      const p = turn(a + time * (1.5 + size * 0.5))
      return { x: round(c * 540 - 10 - p * 45), y: round(p * 540 - 40), r: round(18 + size * 14), alpha: round(13 + size * 14) / 32 }
    }
    if (motion === 'ripple') {
      const turns = time * 1.2 + a, k = i + 50 * (Math.floor(turns) & 1023), p = turn(turns)
      const angle = scatter(k, 5) * Math.PI * 2, far = Math.sqrt(scatter(k, 6)) * 225
      return { x: round(cx + Math.cos(angle) * far), y: round(cy + Math.sin(angle) * far), r: round(3 + p * 19), alpha: round((1 - p) * 30) / 32 }
    }
    const p = turn(time * (0.08 + a * 0.12) + b), y = 480 - p * (480 - surface - 16)
    return { x: round(60 + c * 360 + sway * 6), y: round(y), r: round(3 + size * 5), alpha: y > surface + 18 + wave ? 22 / 32 : 0 }
  })
}

/** Height of the front and rear surface of a liquid at each column. */
export function surfacesAt(level: number, wave: number, time: number): { front: Float32Array; rear: Float32Array } {
  const front = new Float32Array(480), rear = new Float32Array(480)
  for (let x = 0; x < 480; x++) {
    const shared = level + Math.sin(-time * 1.3 + x * 0.035) * wave * 0.45
    front[x] = shared + Math.sin(time * 2.1 + 1 + x * 0.018) * wave
    rear[x] = shared + (Math.sin(-time * 1.6 + x * 0.018) - 1) * wave
  }
  return { front, rear }
}

export const flashOn = (flash: number | undefined, time: number): boolean => !flash || turn(time * flash) < 0.75

/** The frame of a sprite, by the reading or by the time. */
export function frameAt(p: { art: Art; fps?: number; through?: { from: number; to: number } }, v: number, time: number): number {
  if (p.through) return Math.min(p.art.frames - 1, Math.max(0, Math.floor(((v - p.through.from) / (p.through.to - p.through.from)) * p.art.frames)))
  return Math.floor(time * (p.fps ?? 0)) % p.art.frames
}
