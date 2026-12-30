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
  const { w, h, frames, scale, solid } = art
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
  const pixels = new Uint8Array(w * h * frames)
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
  const out: Drawn = { pixels }
  cache.set(art, out)
  return out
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
  const list = (k: 0 | 1) => [...(art.solid ? [] : [null]), ...art.colors.map((c) => c[k].toUpperCase())]
  return { format: 'i4', w: art.w, h: art.h, frames: art.frames, colors: { day: list(0), night: list(1) }, bytes }
}
