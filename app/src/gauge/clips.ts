// The user's own animations: a GIF, video or pictures, made ready for the
// gauge. Everything is kept in the face, with one list of colors for all frames.
import { deflateSync, inflateSync } from 'fflate'
import type { Art, Show } from './animation.ts'
import { hexToRgb, luminance, shadeOf } from './color.ts'
import type { Pixels } from './ownneedle.ts'
import { nearest, pickColors, toHex } from './quantize.ts'
import type { Reading } from './scene.ts'
import { convert, getUnit, sourceOf, type SourceId } from './sources.ts'

export interface ClipPictures {
  /** Size of one frame. Each of its pixels covers `scale` pixels of the screen. */
  w: number
  h: number
  frames: number
  scale: 1 | 2 | 4
  /** Without see-through pixels. */
  solid: boolean
  colors: string[]
  /** One color number a pixel, two in a byte, each frame as its difference to the one before, packed. */
  data: string
  /** The most frames a second. Below 15 if it would flash too fast. */
  most: number
}
export type Plays = 'always' | 'range' | 'follow'
export interface Clip extends ClipPictures {
  id: number
  /** The center, in screen pixels. */
  x: number
  y: number
  fps: number
  /** `follow` picks the frame by the reading, from the first at `from` to the last at `to`. */
  plays: Plays
  reading: number
  /** What `from` and `to` were set for. They follow a change of unit, and mean nothing for another reading. */
  source: SourceId
  unit: string
  from: number | null
  to: number | null
}

export const MAX_CLIPS = 3
export const MAX_FRAMES = 63
export const MAX_FPS = 15
/** More than this could trigger seizures (WCAG 2.3.1). */
const FLASHES = 3
const SCREEN = 480

const rowOf = (w: number) => Math.ceil(w / 2)
export const clipBytes = (c: { w: number; h: number; frames: number }): number => rowOf(c.w) * c.h * c.frames

const toText = (b: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}

/** Makes frames of one size into a clip. `solid` pictures have no see-through pixels. */
export function makeClip(frames: Pixels[], scale: 1 | 2 | 4, solid: boolean): ClipPictures {
  const { w, h } = frames[0], n = frames.length
  // Colors come from all frames, or one that shows up late would have none.
  const step = Math.max(1, Math.ceil((w * h * n) / 9000)) | 1, some: number[][] = []
  for (let i = 0; i < w * h * n; i += step) {
    const { data } = frames[Math.floor(i / (w * h))], o = (i % (w * h)) * 4
    if (solid || data[o + 3] >= 128) some.push([data[o], data[o + 1], data[o + 2]])
  }
  if (!some.length) some.push([0, 0, 0])
  const colors = [...new Set(pickColors(some, solid ? 16 : 15).map(toHex))]
  const list = colors.map((c) => [...hexToRgb(c)]), first = solid ? 0 : 1
  const known = new Uint8Array(32768).fill(255)
  const row = rowOf(w), bytes = new Uint8Array(row * h * n)
  frames.forEach(({ data }, f) => {
    for (let i = 0; i < w * h; i++) {
      if (!solid && data[i * 4 + 3] < 128) continue
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
      if (known[key] === 255) known[key] = nearest(list, [(r & 248) | 4, (g & 248) | 4, (b & 248) | 4]) + first
      const x = i % w
      bytes[(f * h + Math.floor(i / w)) * row + (x >> 1)] |= x & 1 ? known[key] : known[key] << 4
    }
  })
  const most = safeFps(bytes, { w, h, frames: n, scale, solid, colors })
  const frame = row * h
  for (let i = bytes.length - 1; i >= frame; i--) bytes[i] ^= bytes[i - frame]
  return { w, h, frames: n, scale, solid, colors, data: toText(deflateSync(bytes, { level: 6 })), most }
}

type Shape = Pick<Clip, 'w' | 'h' | 'frames'>
/** The pixels as the gauge stores them. Damaged data gives an empty picture. */
function unpack({ w, h, frames, data }: Shape & { data: string }): Uint8Array {
  const frame = rowOf(w) * h, out = new Uint8Array(frame * frames)
  try {
    const packed = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    // It fills this much and no more, whatever the data says.
    out.set(inflateSync(packed, { out: new Uint8Array(out.length) }).subarray(0, out.length))
  } catch { return out }
  for (let i = frame; i < out.length; i++) out[i] ^= out[i - frame]
  return out
}

/** How many frames a second stay below three strong flashes over a quarter of the screen. */
export function safeFps(bytes: Uint8Array, { w, h, frames, scale, solid, colors }: Shape & Pick<Clip, 'scale' | 'solid' | 'colors'>): number {
  const light = [...(solid ? [] : [0]), ...colors.map((c) => luminance(hexToRgb(c)))]
  const CELLS = 10, row = rowOf(w), sums = new Float32Array(CELLS * CELLS * frames), counts = new Float32Array(CELLS * CELLS)
  for (let f = 0; f < frames; f++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const b = bytes[(f * h + y) * row + (x >> 1)], cell = Math.floor((y * CELLS) / h) * CELLS + Math.floor((x * CELLS) / w)
    sums[f * CELLS * CELLS + cell] += light[x & 1 ? b & 15 : b >> 4] ?? 0
    if (!f) counts[cell]++
  }
  const flashes: number[] = []
  for (let c = 0; c < CELLS * CELLS; c++) {
    const at = (f: number) => (counts[c] ? sums[(f % frames) * CELLS * CELLS + c] / counts[c] : 0)
    // Counts turns between brighter and darker over two rounds, after one to get going, so the jump back to the start counts.
    let low = at(0), high = low, way = 0, turns = 0
    for (let f = 1; f <= frames * 3; f++) {
      if (f === frames + 1) turns = 0
      const v = at(f)
      low = Math.min(low, v)
      high = Math.max(high, v)
      if (way >= 0 && high - v >= 0.1) { if (way) turns++; way = -1; low = v } else if (way <= 0 && v - low >= 0.1) { if (way) turns++; way = 1; high = v }
      if (way > 0) low = v; else if (way < 0) high = v
    }
    flashes.push(turns / 4)
  }
  const share = Math.min(1, (w * scale * h * scale) / SCREEN ** 2)
  const needed = Math.floor((0.25 / share) * CELLS * CELLS) + 1
  const worst = needed > flashes.length ? 0 : flashes.sort((a, b) => b - a)[needed - 1]
  return worst ? Math.max(1, Math.min(MAX_FPS, Math.floor((FLASHES * frames) / worst))) : MAX_FPS
}

/** How much of the screen changes with each frame, from 0 to 1. */
export function busy(c: ClipPictures): number {
  if (c.frames < 2) return 0
  const px = unpack(c), frame = rowOf(c.w) * c.h
  let n = 0
  for (let i = frame; i < px.length; i++) { const d = px[i] ^ px[i - frame]; n += (d & 15 ? 1 : 0) + (d >> 4 ? 1 : 0) }
  return (n / (c.frames - 1)) * c.scale ** 2 / SCREEN ** 2
}

const arts = new Map<string, Art>()
/** Its frames, ready to draw. */
export function clipArt(c: Clip): Art {
  // The data is long, but strings compare quickly when they are the same one.
  const old = arts.get(c.data)
  if (old && old.w === c.w && old.scale === c.scale && old.colors.length === c.colors.length) return old
  const art: Art = { w: c.w, h: c.h, frames: c.frames, scale: c.scale, solid: c.solid,
    // Night lets less light through, as for other pictures.
    colors: c.colors.map((x) => [x, shadeOf(x, '#FFFFFF', '#A09080')]), draw: () => {},
    ready: () => {
      const bytes = unpack(c), row = rowOf(c.w), out = new Uint8Array(c.w * c.h * c.frames)
      for (let i = 0; i < out.length; i++) { const x = i % c.w, b = bytes[Math.floor(i / c.w) * row + (x >> 1)]; out[i] = x & 1 ? b & 15 : b >> 4 }
      return out
    } }
  if (arts.size > 12) arts.clear()
  arts.set(c.data, art)
  return art
}

/** Its range in the unit that is on screen now. Null if it was set for another reading. */
export function rangeOf(c: Clip, r: Reading): { from: number | null; to: number | null } | null {
  if (c.source !== r.source) return null
  const s = sourceOf(r), [a, b] = [getUnit(s, c.unit), getUnit(s, r.unit)]
  const now = (v: number | null) => (v === null || a.id === b.id ? v : Number(convert(v, a, b).toFixed(3)))
  return { from: now(c.from), to: now(c.to) }
}

export function showOf(c: Clip, r: Reading): Show | undefined {
  const at = c.plays === 'range' ? rangeOf(c, r) : null
  if (!at || (at.from === null && at.to === null)) return undefined
  return { ...(at.from === null ? {} : { from: at.from }), ...(at.to === null ? {} : { to: at.to }), gap: Number(((r.max - r.min) * 0.01).toFixed(4)) }
}

export function followOf(c: Clip, r: Reading): { from: number; to: number } | undefined {
  if (c.plays !== 'follow' || c.frames < 2) return undefined
  const at = rangeOf(c, r)
  const [from, to] = [at?.from ?? r.min, at?.to ?? r.max]
  return from < to ? { from, to } : { from: r.min, to: r.max }
}

/** Why this range cannot work, or null. */
export const rangeProblem = (from: number | null, to: number | null): string | null =>
  [from, to].some((v) => v !== null && !Number.isFinite(v)) ? 'Enter a number.' : from !== null && to !== null && from >= to ? 'It must begin below where it ends.' : null

export function clipOk(c: Clip): boolean {
  const whole = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
  const limit = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))
  return !!c && typeof c === 'object' && whole(c.id, 0, 1e9) && whole(c.w, 1, SCREEN) && whole(c.h, 1, SCREEN) && whole(c.frames, 1, MAX_FRAMES) && [1, 2, 4].includes(c.scale) &&
    c.w * c.scale <= SCREEN && c.h * c.scale <= SCREEN && typeof c.solid === 'boolean' && Array.isArray(c.colors) && whole(c.colors.length, 1, c.solid ? 16 : 15) &&
    c.colors.every((x) => typeof x === 'string' && /^#[0-9A-F]{6}$/i.test(x)) && typeof c.data === 'string' && c.data.length < 3e6 && /^[A-Za-z0-9+/]*={0,2}$/.test(c.data) &&
    whole(c.x, 0, SCREEN) && whole(c.y, 0, SCREEN) && whole(c.most, 1, MAX_FPS) && whole(c.fps, 1, c.most) && ['always', 'range', 'follow'].includes(c.plays) &&
    whole(c.reading, 0, 3) && typeof c.source === 'string' && typeof c.unit === 'string' && limit(c.from) && limit(c.to) && !rangeProblem(c.from, c.to)
}
