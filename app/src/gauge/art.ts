// Turns the code of an animation's pictures into pixels: 16 colors at most, for
// the preview and for the file.
import type { Art } from './animation.ts'
import { hexToRgb } from './color.ts'
import type { Theme } from './scene.ts'

export interface Drawn {
  /** One color number a pixel, frame after frame. 0 is see-through unless the art is solid. */
  pixels: Uint8Array
}
const cache = new WeakMap<Art, Drawn>()
/** Ready to show, for each color version of a picture. */
const shown = new WeakMap<Art, Partial<Record<Theme, (HTMLCanvasElement | undefined)[]>>>()

export function drawArt(art: Art): Drawn {
  if (art.base) return drawArt(art.base)
  const old = cache.get(art)
  if (old) return old
  if (art.ready) return keep(art, art.ready())
  const { w, h, frames, scale, solid, keys } = art
  const pixels = keys ? drawKeys(art, keys) : new Uint8Array(w * h * frames)
  if (keys) return keep(art, pixels)
  const colors = art.colors.map(([day]) => hexToRgb(day))
  const first = solid ? 0 : 1
  const known = new Map<number, number>()
  const nearest = (r: number, g: number, b: number): number => {
    const key = (r << 16) | (g << 8) | b
    let at = known.get(key)
    if (at === undefined) {
      const far = colors.map((c) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b))
      known.set(key, at = first + far.indexOf(Math.min(...far)))
    }
    return at
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (let f = 0; f < frames; f++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.scale(1 / scale, 1 / scale)
    ctx.save()
    art.draw(ctx, f)
    ctx.restore()
    const px = ctx.getImageData(0, 0, w, h).data
    for (let i = 0; i < w * h; i++) pixels[f * w * h + i] = !solid && px[i * 4 + 3] < 128 ? 0 : nearest(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])
  }
  return keep(art, pixels)
}
const keep = (art: Art, pixels: Uint8Array): Drawn => {
  const out = { pixels }
  cache.set(art, out)
  return out
}

/** Draws in stand-in colors at four times the size. Each pixel takes the one that covers most of it. */
function drawKeys({ w, h, frames, scale, solid, draw }: Art, keys: string[]): Uint8Array {
  const FINE = 4, first = solid ? 0 : 1
  const pixels = new Uint8Array(w * h * frames)
  const known = new Map(keys.map((k, i) => { const [r, g, b] = hexToRgb(k); return [(r << 16) | (g << 8) | b, i + first] }))
  const canvas = document.createElement('canvas')
  canvas.width = w * FINE
  canvas.height = h * FINE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const votes = new Uint8Array(17)
  for (let f = 0; f < frames; f++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w * FINE, h * FINE)
    ctx.scale(FINE / scale, FINE / scale)
    ctx.save()
    draw(ctx, f)
    ctx.restore()
    const px = ctx.getImageData(0, 0, w * FINE, h * FINE).data
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      votes.fill(0)
      for (let j = 0; j < FINE * FINE; j++) {
        const at = ((y * FINE + (j >> 2)) * w * FINE + x * FINE + (j & 3)) * 4
        // Mixed pixels at an edge belong to no color, and do not vote.
        const i = px[at + 3] === 255 ? known.get((px[at] << 16) | (px[at + 1] << 8) | px[at + 2]) : undefined
        if (i !== undefined) votes[i]++
        else if (!solid && px[at + 3] < 128) votes[0]++
      }
      pixels[(f * h + y) * w + x] = votes.indexOf(Math.max(...votes))
    }
  }
  return pixels
}

/** One frame in the colors of a theme, at its own small size. */
export function artFrame(art: Art, frame: number, theme: Theme): HTMLCanvasElement {
  const drawn = drawArt(art)
  if (!shown.has(art)) shown.set(art, {})
  const list = shown.get(art)![theme] ??= []
  const old = list[frame]
  if (old) return old
  const canvas = document.createElement('canvas')
  canvas.width = art.w
  canvas.height = art.h
  const ctx = canvas.getContext('2d')!
  const out = ctx.createImageData(art.w, art.h)
  const colors = art.colors.map((c) => hexToRgb(c[theme === 'day' ? 0 : 1]))
  const from = frame * art.w * art.h
  for (let i = 0; i < art.w * art.h; i++) {
    const c = colors[drawn.pixels[from + i] - (art.solid ? 0 : 1)]
    if (c) out.data.set([...c, 255], i * 4)
  }
  ctx.putImageData(out, 0, 0)
  return (list[frame] = canvas)
}

/** The picture as the gauge stores it: 4 bits a pixel, left one in the high half. */
export function packArt(art: Art): { format: 'i4'; w: number; h: number; frames: number; colors: Record<Theme, (string | null)[]>; bytes: Uint8Array } {
  const { pixels } = drawArt(art)
  const row = Math.ceil(art.w / 2)
  const bytes = new Uint8Array(row * art.h * art.frames)
  for (let i = 0; i < pixels.length; i++) {
    const x = i % art.w
    bytes[Math.floor(i / art.w) * row + (x >> 1)] |= x & 1 ? pixels[i] : pixels[i] << 4
  }
  return { format: 'i4', w: art.w, h: art.h, frames: art.frames, colors: colorsOf(art), bytes }
}

/** Its color list for the gauge. The first is see-through, unless it is solid. */
export function colorsOf(art: Art): Record<Theme, (string | null)[]> {
  const list = (k: 0 | 1) => [...(art.solid ? [] : [null]), ...art.colors.map((c) => c[k].toUpperCase())]
  return { day: list(0), night: list(1) }
}
