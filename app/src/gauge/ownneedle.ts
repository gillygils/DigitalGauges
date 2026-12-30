// The user's own picture as a needle. It is kept as the gauge needs it, with
// 15 colors at most, so the face explains itself and is quick to draw.
import type { Art } from './animation.ts'
import { hexToRgb, shadeOf } from './color.ts'

export interface NeedlePicture {
  w: number
  h: number
  colors: string[]
  /** One color number a pixel, two in a byte, as base64. 0 is see-through. */
  pixels: string
  /** The point it turns around, from 0 to 1 across and down. */
  x: number
  y: number
  /** In hundredths of the length of a plain needle. */
  size: number
}
export const MAX_SIDE = 260
export const PIVOT_X = [0, 1] as const
export const PIVOT_Y = [0.3, 1] as const
export const SIZE_RANGE = [40, 120] as const
const COLORS = 15
/** Turning a larger picture would be slow on the gauge. */
const MOST_PIXELS = 50000

export interface Pixels { data: Uint8ClampedArray; w: number; h: number }

export const hasClear = ({ data }: Pixels): boolean => {
  let clear = 0
  for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++
  return clear > data.length / 400
}

/** Makes the color around the edge see-through, as far in as it goes without a break. */
export function clearBackground({ data, w, h }: Pixels): Pixels {
  const out = new Uint8ClampedArray(data)
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].filter((i) => data[i * 4 + 3] >= 128)
  if (!corners.length) return { data: out, w, h }
  const near = (i: number) => out[i * 4 + 3] < 128 || corners.some((c) => Math.abs(data[i * 4] - data[c * 4]) + Math.abs(data[i * 4 + 1] - data[c * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[c * 4 + 2]) < 70)
  const seen = new Uint8Array(w * h), todo: number[] = []
  const visit = (i: number) => { if (!seen[i] && near(i)) { seen[i] = 1; todo.push(i) } }
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1) }
  while (todo.length) {
    const i = todo.pop()!, x = i % w
    out[i * 4 + 3] = 0
    if (x) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
  }
  return { data: out, w, h }
}

/** Without the empty space around it. Null if nothing is left. */
export function trim({ data, w, h }: Pixels): Pixels | null {
  let [x0, y0, x1, y1] = [w, h, -1, -1]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] >= 128) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  if (x1 < x0) return null
  const nw = x1 - x0 + 1, nh = y1 - y0 + 1, out = new Uint8ClampedArray(nw * nh * 4)
  for (let y = 0; y < nh; y++) out.set(data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * nw * 4)
  return { data: out, w: nw, h: nh }
}

/** The colors that suit a picture best: the boxes with the widest spread are split, then settled. */
function pickColors(px: number[][]): number[][] {
  const mean = (box: number[][]) => [0, 1, 2].map((k) => box.reduce((n, p) => n + p[k], 0) / box.length)
  const spread = (box: number[][]) => [0, 1, 2].map((k) => { let lo = 255, hi = 0; for (const p of box) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]) } return hi - lo })
  const boxes = [px]
  while (boxes.length < COLORS) {
    const score = boxes.map((b) => Math.max(...spread(b)) * Math.sqrt(b.length))
    const at = score.indexOf(Math.max(...score))
    const wide = spread(boxes[at]), k = wide.indexOf(Math.max(...wide))
    if (!wide[k]) break
    const middle = mean(boxes[at])[k]
    const [low, high] = [boxes[at].filter((p) => p[k] <= middle), boxes[at].filter((p) => p[k] > middle)]
    if (!low.length || !high.length) break
    boxes.splice(at, 1, low, high)
  }
  let colors = boxes.map(mean)
  for (let round = 0; round < 4; round++) {
    const groups: number[][][] = colors.map(() => [])
    for (const p of px) groups[nearest(colors, p)].push(p)
    colors = colors.map((c, i) => (groups[i].length ? mean(groups[i]) : c))
  }
  return colors
}
const nearest = (colors: number[][], [r, g, b]: ArrayLike<number> & Iterable<number>): number => {
  let best = 0, least = Infinity
  colors.forEach((c, i) => {
    const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2
    if (d < least) { least = d; best = i }
  })
  return best
}

export function makePicture({ data, w, h }: Pixels): NeedlePicture {
  const solid: number[][] = []
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 128) solid.push([data[i], data[i + 1], data[i + 2]])
  // Enough to choose colors from, and quick on a phone.
  const step = Math.ceil(solid.length / 6000)
  const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
  const colors = [...new Set(pickColors(solid.filter((_, i) => i % step === 0)).map(hex))]
  const list = colors.map((c) => [...hexToRgb(c)])
  const row = Math.ceil(w / 2), bytes = new Uint8Array(row * h)
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 128) continue
    const x = i % w, v = nearest(list, [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]) + 1
    bytes[Math.floor(i / w) * row + (x >> 1)] |= x & 1 ? v : v << 4
  }
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { w, h, colors, pixels: btoa(text), x: 0.5, y: 0.8, size: 100 }
}

export function pictureOk(p: NeedlePicture): boolean {
  const within = (v: unknown, [lo, hi]: readonly [number, number]) => typeof v === 'number' && v >= lo && v <= hi
  const side = (v: unknown) => Number.isInteger(v) && within(v, [1, MAX_SIDE])
  return !!p && typeof p === 'object' && side(p.w) && side(p.h) && Array.isArray(p.colors) && p.colors.length >= 1 && p.colors.length <= COLORS &&
    p.colors.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) && typeof p.pixels === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(p.pixels) &&
    p.pixels.length === Math.ceil((Math.ceil(p.w / 2) * p.h) / 3) * 4 && within(p.x, PIVOT_X) && within(p.y, PIVOT_Y) && within(p.size, SIZE_RANGE)
}

/** Its pixels as a canvas, for scaling. */
function unpack({ w, h, colors, pixels }: NeedlePicture): HTMLCanvasElement {
  const bytes = atob(pixels), row = Math.ceil(w / 2)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!, out = ctx.createImageData(w, h), list = colors.map(hexToRgb)
  for (let i = 0; i < w * h; i++) {
    const x = i % w, b = bytes.charCodeAt(Math.floor(i / w) * row + (x >> 1))
    const c = list[(x & 1 ? b & 15 : b >> 4) - 1]
    if (c) out.data.set([...c, 255], i * 4)
  }
  ctx.putImageData(out, 0, 0)
  return canvas
}

const drawn = new WeakMap<NeedlePicture, Map<number, { art: Art; pivot: { x: number; y: number } }>>()

/** The picture for a needle of a length, measured from the turning point to the tip. */
export function ownNeedle(p: NeedlePicture, length: number): { art: Art; pivot: { x: number; y: number } } {
  const lengths = drawn.get(p) ?? drawn.set(p, new Map()).get(p)!
  const old = lengths.get(length)
  if (old) return old
  const k = Math.min((length * p.size) / 100 / (p.y * p.h), Math.sqrt(MOST_PIXELS / (p.w * p.h)), 470 / Math.max(p.w, p.h))
  const w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k))
  const art: Art = { w, h, frames: 1, scale: 1,
    // Night lets less light through, as for the shapes.
    colors: p.colors.map((c) => [c, shadeOf(c, '#FFFFFF', '#A09080')]),
    draw: (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(unpack(p), 0, 0, w, h) } }
  const out = { art, pivot: { x: Math.round(p.x * w), y: Math.round(p.y * h) } }
  lengths.set(length, out)
  return out
}
