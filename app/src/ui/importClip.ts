// Turns a GIF, a video or some pictures into frames, and those into a clip.
// Everything happens on the user's device.
import { MAX_FPS, MAX_FRAMES, makeClip, type ClipPictures } from '../gauge/clips.ts'
import { readGif } from '../gauge/gif.ts'
import { clearBackground, hasClear, type Pixels } from '../gauge/ownneedle.ts'

/** Frames as they were in the file, only smaller, with the time each begins. */
export interface Source { frames: Pixels[]; at: number[]; seconds: number; w: number; h: number; hasClear: boolean; /** What was left out, for the user. */ note: string | null }

const MAX_SECONDS = 10
/** The pictures may not fill the phone's memory. */
const MOST_FRAMES = 150
const sideFor = (count: number) => (count > 20 ? 240 : 480)

function paper(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  return ctx
}
function shrink(from: CanvasImageSource, w: number, h: number, side: number): Pixels {
  const k = Math.min(1, side / Math.max(w, h)), nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k))
  const ctx = paper(nw, nh)
  ctx.drawImage(from, 0, 0, nw, nh)
  return { data: ctx.getImageData(0, 0, nw, nh).data, w: nw, h: nh }
}
const finish = (frames: Pixels[], at: number[], seconds: number, note: string | null = null): Source =>
  ({ frames, at, seconds, w: frames[0].w, h: frames[0].h, hasClear: hasClear(frames[0]), note })

function fromGif(bytes: Uint8Array): Source {
  let count = 0, long = 0
  readGif(bytes, (f) => { count++; long += f.delay; return long < MAX_SECONDS && count < 2000 })
  const cut = long >= MAX_SECONDS
  // A GIF with very many frames loses some, evenly.
  const every = Math.max(1, Math.ceil(count / MOST_FRAMES)), side = sideFor(count / every)
  const frames: Pixels[] = [], at: number[] = []
  let ctx: CanvasRenderingContext2D | null = null, n = 0, time = 0
  readGif(bytes, (f) => {
    ctx ??= paper(f.w, f.h)
    if (n++ % every === 0) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(f.data), f.w, f.h), 0, 0)
      frames.push(shrink(ctx.canvas, f.w, f.h, side))
      at.push(time)
    }
    time += f.delay
    return n < count
  })
  if (!frames.length) throw new Error('empty GIF')
  return finish(frames, at, Math.min(time, MAX_SECONDS), cut ? `Only the first ${MAX_SECONDS} seconds are used.` : null)
}

async function fromPictures(files: File[]): Promise<Source> {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, MAX_FRAMES)
  const frames: Pixels[] = []
  let ctx: CanvasRenderingContext2D | null = null
  for (const file of sorted) {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const [w, h] = [img.naturalWidth || 480, img.naturalHeight || 480]
      if (!ctx) { const s = shrink(img, w, h, sideFor(sorted.length)); ctx = paper(s.w, s.h) }
      // Every picture goes in the middle of the first one's shape.
      const { width, height } = ctx.canvas, k = Math.min(width / w, height / h)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(img, (width - w * k) / 2, (height - h * k) / 2, w * k, h * k)
      frames.push({ data: ctx.getImageData(0, 0, width, height).data, w: width, h: height })
    } finally { URL.revokeObjectURL(url) }
  }
  return finish(frames, frames.map((_, i) => i / 10), frames.length / 10, files.length > MAX_FRAMES ? `Only the first ${MAX_FRAMES} pictures are used.` : null)
}

const event = (el: HTMLVideoElement, name: string) => new Promise<void>((done, fail) => {
  const end = (ok: boolean) => { el.removeEventListener(name, good); el.removeEventListener('error', bad); clearTimeout(timer); if (ok) done(); else fail(new Error('video')) }
  const good = () => end(true), bad = () => end(false), timer = setTimeout(bad, 8000)
  el.addEventListener(name, good)
  el.addEventListener('error', bad)
})

async function fromVideo(file: File, progress: (share: number) => void): Promise<Source> {
  const url = URL.createObjectURL(file), video = document.createElement('video')
  try {
    video.muted = video.playsInline = true
    video.preload = 'auto'
    const ready = event(video, 'loadeddata')
    video.src = url
    video.load()
    await ready
    const long = Number.isFinite(video.duration) ? video.duration : MAX_SECONDS, seconds = Math.min(long, MAX_SECONDS)
    const count = Math.max(1, Math.floor(seconds * 10)), frames: Pixels[] = [], at: number[] = []
    for (let i = 0; i < count; i++) {
      const time = i / 10 + 0.02
      if (time < long && Math.abs(video.currentTime - time) > 0.001) {
        const there = event(video, 'seeked')
        video.currentTime = time
        await there
      }
      frames.push(shrink(video, video.videoWidth, video.videoHeight, sideFor(count)))
      at.push(i / 10)
      progress((i + 1) / count)
    }
    return finish(frames, at, count / 10, long > MAX_SECONDS + 0.1 ? `Only the first ${MAX_SECONDS} seconds are used. Trim the video first to use another part.` : null)
  } finally {
    video.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

/** Throws a message for the user. */
export async function readSource(files: File[], progress: (share: number) => void): Promise<Source> {
  try {
    const [file] = files
    if (files.length === 1) {
      const bytes = new Uint8Array(await file.slice(0, 6).arrayBuffer())
      if (String.fromCharCode(...bytes.subarray(0, 4)) === 'GIF8') return fromGif(new Uint8Array(await file.arrayBuffer()))
      if (file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name)) return await fromVideo(file, progress)
    }
    return await fromPictures(files.filter((f) => !f.type.startsWith('video/')))
  } catch {
    throw new Error(files.length > 1 ? 'Those pictures could not be opened. Choose PNG or JPG pictures.' : 'That file could not be opened. Try a GIF, an MP4 video, or PNG or JPG pictures.')
  }
}

export interface Settings {
  /** Cuts the picture to a square that covers the whole screen. */
  fill: boolean
  /** The longer side on the screen, when it does not fill it. */
  size: number
  scale: 1 | 2 | 4
  /** Frames for each second of the original. */
  rate: number
  start: number
  seconds: number
  clear: boolean
}
export const RATES = [6, 10, 15] as const
export const framesOf = (s: Settings, from: Source): number => (from.frames.length === 1 ? 1 : Math.max(1, Math.min(MAX_FRAMES, Math.round(s.seconds * s.rate))))
export const sizeOf = (s: Settings, from: Source): { w: number; h: number } => {
  if (s.fill) return { w: 480 / s.scale, h: 480 / s.scale }
  const k = s.size / Math.max(from.w, from.h) / s.scale
  return { w: Math.max(1, Math.round(from.w * k)), h: Math.max(1, Math.round(from.h * k)) }
}

/** Settings that fit on a face, as smooth and sharp as there is room for. */
export function firstSettings(from: Source, used: number): Settings {
  const fill = !from.hasClear
  const s: Settings = { fill, size: 280, scale: fill ? 2 : 1, rate: 10, start: 0, seconds: Math.max(0.1, from.seconds), clear: false }
  // About what is left beside a small background and the lettering.
  const ROOM = Math.max(100_000, 850_000 - used)
  const fits = (x: Settings) => { const { w, h } = sizeOf(x, from); return Math.ceil(w / 2) * h * framesOf(x, from) <= ROOM }
  for (const scale of [s.scale, s.scale === 1 ? 2 : 4] as const) for (const rate of [10, 6]) if (fits({ ...s, scale, rate })) return { ...s, scale, rate }
  return { ...s, scale: 4, rate: 6 }
}

export function prepare(from: Source, s: Settings): ClipPictures & { fps: number } {
  const count = framesOf(s, from), { w, h } = sizeOf(s, from)
  const source = paper(from.w, from.h), target = paper(w, h), solid = !s.clear && !from.hasClear
  const cleared = new Map<number, Pixels>(), frames: Pixels[] = []
  for (let i = 0; i < count; i++) {
    const time = (s.start + i / s.rate) % from.seconds
    let k = from.at.length - 1
    while (k > 0 && from.at[k] > time + 1e-6) k--
    if (!cleared.has(k)) cleared.set(k, s.clear ? clearBackground(from.frames[k]) : from.frames[k])
    source.putImageData(new ImageData(new Uint8ClampedArray(cleared.get(k)!.data), from.w, from.h), 0, 0)
    target.clearRect(0, 0, w, h)
    if (s.fill) {
      const side = Math.min(from.w, from.h)
      target.drawImage(source.canvas, (from.w - side) / 2, (from.h - side) / 2, side, side, 0, 0, w, h)
    } else target.drawImage(source.canvas, 0, 0, w, h)
    frames.push({ data: target.getImageData(0, 0, w, h).data, w, h })
  }
  const made = makeClip(frames, s.scale, solid)
  return { ...made, fps: Math.max(1, Math.min(made.most, MAX_FPS, s.rate)) }
}
