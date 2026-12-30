// Draws a scene the way the gauge will: a fixed picture, then the live parts.
import { dotsAt, flashOn, frameAt, hold, isThere, surfacesAt, type Dot, type Motion, type Show } from './animation.ts'
import { artFrame } from './art.ts'
import type { Art } from './animation.ts'
import { rangeAt, reach } from './bands.ts'
import { hexToRgb, toScreenColors } from './color.ts'
import { charWidth, fontSpec, textWidth, type FontId } from './fonts.ts'
import {
  C, SIZE, buildLayout, formatValue, polar, valueToAngle,
  type AlertState, type BarLook, type Layout, type LivePart, type Worn, type Point,
} from './layout.ts'
import type { Palette, Scene, Theme } from './scene.ts'

export interface Frame {
  /** Position of the needle or bar, which glides. */
  shown: number
  /** Newest reading, or null when the sensor is not answering. */
  value: number | null
  alerts: AlertState
  /** How far a fading bar has changed from `was`, from 0 to 1. Left out, it is done. */
  fade?: number
  was?: Mood
}

/** What a reading's color depends on: its place in the color ranges, and whether it is past a limit. */
export interface Mood { range: number | null; warn: boolean }

type Ctx = CanvasRenderingContext2D

const rad = (deg: number) => (deg * Math.PI) / 180

export const newCanvas = (): [HTMLCanvasElement, Ctx] => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!]
}

function band(ctx: Ctx, r0: number, r1: number, from: number, to: number, [cx, cy]: Point = [C, C]) {
  if (to === from) return
  if (to < from) [from, to] = [to, from]
  ctx.beginPath()
  ctx.arc(cx, cy, r1, rad(from), rad(to))
  ctx.arc(cx, cy, r0, rad(to), rad(from), true)
  ctx.closePath()
  ctx.fill()
}

/** A color between two others. */
function mix(a: string, b: string, share: number): string {
  const [x, y] = [hexToRgb(a), hexToRgb(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * share)).join(',')})`
}

/** Draws a bar up to a share (0 to 1) of its full sweep. `begin` and `end` leave out what is outside them. */
function bar(ctx: Ctx, r0: number, r1: number, start: number, sweep: number, share: number, look: BarLook = {}, center?: Point, begin = 0, end = 1) {
  const dir = Math.sign(sweep)
  if (look.marker) {
    const mid = start + sweep * share
    band(ctx, r0 - 5, r1 + 3, mid - look.marker / 2, mid + look.marker / 2, center)
  } else if (look.segments) {
    const each = sweep / look.segments
    const gap = ((look.gap ?? 0) / 2) * dir
    // A piece is never split. It is past `begin` if its middle is.
    for (let i = Math.max(0, Math.ceil(begin * look.segments - 0.5)); i < Math.min(Math.round(share * look.segments), end < 1 ? Math.ceil(end * look.segments - 0.5) : Infinity); i++)
      band(ctx, r0, r1, start + each * i + gap, start + each * (i + 1) - gap, center)
  } else if (Math.min(share, end) > begin) {
    band(ctx, r0, r1, start + sweep * begin, start + sweep * Math.min(share, end), center)
  }
}

/** Baseline that puts capitals and digits exactly on the given center line. */
function baseline(ctx: Ctx, y: number) {
  return y + ctx.measureText('0').actualBoundingBoxAscent / 2
}

export const digitHeight = (ctx: Ctx, font: FontId, size: number): number => {
  ctx.font = fontSpec(font, size)
  return ctx.measureText('0').actualBoundingBoxAscent
}

function label(ctx: Ctx, font: FontId, text: string, x: number, y: number, size: number, edged = false) {
  ctx.font = fontSpec(font, size)
  ctx.textAlign = 'center'
  if (edged) ctx.strokeText(text, x, baseline(ctx, y))
  else ctx.fillText(text, x, baseline(ctx, y))
}

export function drawFace(ctx: Ctx, s: Scene, theme: Theme, image: CanvasImageSource | null) {
  ctx.fillStyle = s.colors[theme].face
  ctx.fillRect(0, 0, SIZE, SIZE)
  if (!image) return
  ctx.drawImage(image, 0, 0, SIZE, SIZE)
  const dim = s.imageDim / 100
  // Night keeps the picture but lets through 40% of its daytime light.
  const [r, g, b] = theme === 'night' ? [0, 0, 0] : hexToRgb(s.colors.day.face)
  ctx.fillStyle = `rgba(${r},${g},${b},${theme === 'night' ? 1 - (1 - dim) * 0.4 : dim})`
  ctx.fillRect(0, 0, SIZE, SIZE)
}

export function drawStatics(ctx: Ctx, layout: Layout, p: Palette, theme: Theme) {
  for (const part of layout.statics) {
    ctx.fillStyle = ctx.strokeStyle = ('own' in part && part.own?.[theme]) || p[part.color]
    ctx.globalAlpha = 'alpha' in part ? (part.alpha ?? 1) : 1
    if (part.type === 'arc') {
      if (part.look) bar(ctx, part.r0, part.r1, part.from, part.to - part.from, 1, part.look, part.center)
      else band(ctx, part.r0, part.r1, part.from, part.to, part.center)
    } else if (part.type === 'line') {
      ctx.lineWidth = part.width
      ctx.beginPath()
      ctx.moveTo(part.x0, part.y0)
      ctx.lineTo(part.x1, part.y1)
      ctx.stroke()
    } else if (part.type === 'tick') {
      ctx.lineWidth = part.width
      ctx.beginPath()
      ctx.moveTo(...polar(part.angle, part.r0, part.center))
      ctx.lineTo(...polar(part.angle, part.r1, part.center))
      ctx.stroke()
    } else {
      words(ctx, part, part.own?.[theme] ?? p[part.color], theme)
    }
  }
  ctx.globalAlpha = 1
}

/** The dial and words as they go on top of an animation. The gauge has no half see-through pixels there, so each is
 * there or not. Those that are not keep the color of the face, but are see-through. `plain` is the face with them on it. */
export function drawOver(layout: Layout, p: Palette, theme: Theme, plain: ImageData): ImageData {
  const [, ctx] = newCanvas()
  drawStatics(ctx, layout, p, theme)
  const px = ctx.getImageData(0, 0, SIZE, SIZE), d = px.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    // The edges of letters take the letter's color, or they would have a rim. Thin faint lines stay faint.
    if (a < 110) { d[i] = plain.data[i]; d[i + 1] = plain.data[i + 1]; d[i + 2] = plain.data[i + 2] }
    d[i + 3] = a < 72 ? 0 : 255
  }
  return px
}

/** What a moving face remembers between two drawings. */
export interface Moving { time: number; held: (number | null)[] }

const words = (ctx: Ctx, part: { font: FontId; text: string; x: number; y: number; size: number; outline?: number; edge?: Record<Theme, string> }, color: string, theme: Theme) => {
  if (part.outline) edge(ctx, part.outline, part.edge?.[theme], () => label(ctx, part.font, part.text, part.x, part.y, part.size, true))
  ctx.fillStyle = color
  label(ctx, part.font, part.text, part.x, part.y, part.size)
}
/** The edge around words and numbers. */
function edge(ctx: Ctx, pad: number, color = '#000000', draw: () => void) {
  ctx.strokeStyle = color
  ctx.lineWidth = pad * 2 - 2
  ctx.lineJoin = 'round'
  draw()
}
/** What a picture looks like at a reading. */
const worn = ({ art, looks }: { art: Art; looks: Worn[] }, held: number | null): Art => looks.find((l) => isThere(l.show, held))?.art ?? art

let paper: CanvasRenderingContext2D | undefined
/** A turning picture. What it reveals stays still. */
function drawPointer(ctx: Ctx, part: Extract<LivePart, { type: 'pointer' }>, value: number, held: number | null, theme: Theme) {
  paper ??= newCanvas()[1]
  const p = paper, size = part.art.scale
  // The gauge turns it in quarter degrees.
  const turn = Math.round((valueToAngle(value, part.min, part.max, part.start, part.sweep) + 90) * 4) / 4
  p.setTransform(1, 0, 0, 1, 0, 0)
  p.globalCompositeOperation = 'source-over'
  p.clearRect(0, 0, SIZE, SIZE)
  p.imageSmoothingEnabled = true
  p.translate(part.center[0] + 0.5, part.center[1] + 0.5)
  p.rotate(rad(turn))
  p.drawImage(artFrame(worn(part, held), 0, theme), -part.pivot.x * size, -part.pivot.y * size, part.art.w * size, part.art.h * size)
  if (part.reveal) {
    p.setTransform(1, 0, 0, 1, 0, 0)
    p.globalCompositeOperation = 'source-atop'
    p.drawImage(artFrame(worn(part.reveal, held), 0, theme), part.reveal.x, part.reveal.y)
  }
  ctx.drawImage(p.canvas, 0, 0)
}
function drawDots(ctx: Ctx, dots: Dot[], color: string, motion?: Motion) {
  ctx.fillStyle = ctx.strokeStyle = color
  for (const d of dots) {
    if (!d.alpha) continue
    ctx.globalAlpha = d.alpha
    if (motion === 'rain') {
      // It leans one pixel in twelve.
      for (let y = 0; y <= d.r; y += 12) ctx.fillRect(d.x - y / 12, d.y + y, 2, Math.min(12, d.r + 1 - y))
      continue
    }
    if (motion === 'ripple') {
      const out = Math.sqrt(d.r * d.r + d.r), hole = Math.sqrt(Math.max(0, d.r * d.r - 5 * d.r))
      ctx.lineWidth = out - hole
      ctx.beginPath()
      ctx.arc(d.x + 0.5, d.y + 0.5, (out + hole) / 2, 0, Math.PI * 2)
      ctx.stroke()
      continue
    }
    ctx.beginPath()
    ctx.arc(d.x + 0.5, d.y + 0.5, d.r + 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
function drawLiquid(ctx: Ctx, level: number, wave: number, time: number, color: string) {
  const { front, rear } = surfacesAt(level, wave, time)
  for (const [line, c] of [[rear, mix('#000000', color, 13 / 32)], [front, color]] as const) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.moveTo(0, SIZE)
    for (let x = 0; x < SIZE; x++) ctx.lineTo(x + 0.5, line[x])
    ctx.lineTo(SIZE, line[SIZE - 1])
    ctx.lineTo(SIZE, SIZE)
    ctx.fill()
  }
}

/** `frames` has one entry per reading, in scene order. `moving` is only needed by animated faces. */
export function drawLive(ctx: Ctx, layout: Layout, p: Palette, theme: Theme, frames: Frame[], moving?: Moving) {
  const time = moving?.time ?? 0
  for (const part of layout.live) {
    const f = frames[part.reading]
    const held = moving ? moving.held[part.reading] : f.value
    if (part.show || part.flash) {
      const there = isThere(part.show, held)
      if (!there || !flashOn(part.flash, time)) continue
    }
    const warn = f.alerts.high || f.alerts.low
    /** A color range wins over a warning. The words HIGH and LOW still show. */
    const colorOf = (m: Mood, own: string) => (part.ranges && m.range !== null ? part.ranges[m.range]?.color[theme] ?? own : m.warn ? p.warn : own)
    const now = (v: number | null): Mood => ({ warn, range: 'min' in part ? rangeAt(part.ranges, v, part) : null })
    if (part.type === 'needle') {
      const v = f.value === null ? part.min : f.shown
      const angle = valueToAngle(v, part.min, part.max, part.start, part.sweep)
      ctx.save()
      ctx.translate(...part.center)
      ctx.rotate(rad(angle))
      ctx.fillStyle = colorOf(now(f.value), part.own?.[theme] ?? p.live)
      ctx.beginPath()
      ctx.moveTo(-part.tail, -part.baseWidth / 2)
      ctx.lineTo(part.length, -part.tipWidth / 2)
      ctx.lineTo(part.length, part.tipWidth / 2)
      ctx.lineTo(-part.tail, part.baseWidth / 2)
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = p.marks
      ctx.beginPath()
      ctx.arc(...part.center, part.capR, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = p.face
      ctx.beginPath()
      ctx.arc(...part.center, part.capR - (part.capR > 15 ? 4 : 3), 0, Math.PI * 2)
      ctx.fill()
    } else if (part.type === 'arc') {
      if (f.value === null) continue
      const color = part.own?.[theme] ?? p.live
      const share = (v: number) => valueToAngle(v, part.min, part.max, 0, 1)
      const draw = (begin?: number, end?: number) => bar(ctx, part.rInner, part.rOuter, part.start, part.sweep, share(f.shown), part.look, part.center, begin, end)
      if (part.warn === 'bands') {
        ctx.fillStyle = color
        draw()
        // The first range in the list goes on top, and the warnings only show where there is none.
        ctx.fillStyle = p.warn
        if (part.low !== null) draw(0, share(part.low))
        if (part.limit !== null) draw(share(part.limit))
        for (const x of [...(part.ranges ?? [])].reverse()) {
          const { from, to } = reach(x, part)
          ctx.fillStyle = x.color[theme]
          if (to > part.min && from < part.max) draw(share(from), share(to))
        }
      } else if (part.warn === 'past' && part.limit !== null && part.limit > part.min) {
        // The bar always passes through a low warning, so that one still changes all of it.
        ctx.fillStyle = f.alerts.low ? p.warn : color
        draw()
        ctx.fillStyle = p.warn
        if (part.limit < part.max) draw(share(part.limit))
      } else {
        const to = colorOf(now(f.value), color)
        ctx.fillStyle = part.warn === 'fade' && f.was ? mix(colorOf(f.was, color), to, f.fade ?? 1) : to
        draw()
      }
    } else if (part.type === 'number') {
      const text = f.value === null ? '--' : formatValue(f.value, part.decimals)
      const own = part.own?.[theme] ?? p.number
      ctx.fillStyle = part.fixed ? own : colorOf(now(f.value === null ? null : Number(text)), own)
      ctx.font = fontSpec(part.font, part.size)
      ctx.textAlign = 'center'
      const y = baseline(ctx, part.y)
      // Every digit gets the same width, so the number does not jitter.
      const each = (draw: (ch: string, x: number) => void) => {
        let x = part.x - textWidth(text, part.size, part.font) / 2
        for (const ch of text) {
          const w = charWidth(ch, part.size, part.font)
          draw(ch, x + w / 2)
          x += w
        }
      }
      if (part.outline) edge(ctx, part.outline, part.edge?.[theme], () => each((ch, x) => ctx.strokeText(ch, x, y)))
      each((ch, x) => ctx.fillText(ch, x, y))
    } else if (part.type === 'alert') {
      if (part.above !== undefined ? !f.alerts.high : !f.alerts.low) continue
      words(ctx, part, part.own?.[theme] ?? p.warn, theme)
    } else if (part.type === 'nodata') {
      if (f.value === null) words(ctx, part, part.own?.[theme] ?? p.warn, theme)
    } else if (f.value === null) {
      continue // Pictures wait for a reading.
    } else if (part.type === 'label') {
      words(ctx, part, part.own?.[theme] ?? p.marks, theme)
    } else if (part.type === 'sprite') {
      const { travel } = part, art = worn(part, held)
      // A moving picture goes on only with its frames.
      const at = part.fps ? Math.floor(time * part.fps) / part.fps : time
      const way = travel ? (at % travel.seconds) / travel.seconds : 0
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(artFrame(art, frameAt(part, f.value, time), theme), Math.round(part.x + ((travel?.x ?? part.x) - part.x) * way),
        Math.round(part.y + ((travel?.y ?? part.y) - part.y) * way), art.w * art.scale, art.h * art.scale)
    } else if (part.type === 'pointer') {
      drawPointer(ctx, part, f.shown, held, theme)
    } else if (part.type === 'fill') {
      const level = part.bottom - Math.min(1, Math.max(0, (f.shown - part.min) / (part.max - part.min))) * (part.bottom - part.top)
      const color = (warn ? part.warnColor : part.own)![theme]
      drawLiquid(ctx, level, part.wave, time, color)
      drawDots(ctx, dotsAt('rise', part.bubbles, time, 0, 0, { surface: level, wave: part.wave }), mix(color, '#FFFFFF', 11 / 32))
    } else if (part.type === 'particles') {
      drawDots(ctx, dotsAt(part.motion, part.count, time, part.x, part.y, { reach: part.reach }), part.own![theme], part.motion)
    }
  }
}

/** Keeps the fixed picture, so each frame only draws the live parts. */
export class GaugePainter {
  private readonly fixed: HTMLCanvasElement
  /** What is drawn on the face, when something moves behind it. */
  private readonly over: HTMLCanvasElement | null = null
  private readonly layout: Layout
  private readonly palette: Palette
  private readonly theme: Theme
  private readonly moving: Moving = { time: 0, held: [] }
  /** One for each reading, or two parts could change at different values. */
  private readonly gaps: number[] = []

  constructor(scene: Scene, theme: Theme, image: CanvasImageSource | null) {
    const [canvas, ctx] = newCanvas()
    this.fixed = canvas
    this.layout = buildLayout(scene)
    this.palette = scene.colors[theme]
    this.theme = theme
    const { live, backdrops = [], base, clips = [] } = this.layout
    const widen = (reading: number, all: { show?: Show }[]) => { for (const { show } of all) this.gaps[reading] = Math.max(this.gaps[reading] ?? 0, show?.gap ?? 0) }
    for (const p of [...live, ...clips]) widen(p.reading, [p, ...('looks' in p ? p.looks : []), ...('reveal' in p && p.reveal ? p.reveal.looks : [])])
    for (const b of backdrops) widen(0, [b, ...b.looks])
    if (base) widen(0, base.looks)
    drawFace(ctx, scene, theme, image)
    drawStatics(ctx, this.layout, this.palette, theme)
    if (!clips.length) return
    const [over, top] = newCanvas()
    top.putImageData(drawOver(this.layout, this.palette, theme, ctx.getImageData(0, 0, SIZE, SIZE)), 0, 0)
    this.over = over
  }

  /** `time` is in seconds, for animated faces. */
  paint(ctx: Ctx, frames: Frame[], time = 0) {
    const m = this.moving
    m.time = time
    ctx.drawImage(this.fixed, 0, 0)
    m.held = frames.map((f, i) => hold(m.held[i] ?? null, f.value, this.gaps[i] ?? 0))
    const backdrop = this.layout.backdrops?.find((b) => isThere(b.show, m.held[0]))
    const behind = backdrop ?? this.layout.base
    if (behind) ctx.drawImage(artFrame(worn(behind, m.held[0]), 0, this.theme), 0, 0)
    if (this.over) {
      drawLive(ctx, { statics: [], live: this.layout.clips! }, this.palette, this.theme, frames, m)
      // Only where an animation covers them. Elsewhere they are part of the face, with smooth edges.
      for (const c of this.layout.clips!) if (frames[c.reading].value !== null && isThere(c.show, m.held[c.reading])) {
        const x = Math.max(0, c.x), y = Math.max(0, c.y), w = Math.min(SIZE, c.x + c.art.w * c.art.scale) - x, h = Math.min(SIZE, c.y + c.art.h * c.art.scale) - y
        if (w > 0 && h > 0) ctx.drawImage(this.over, x, y, w, h, x, y, w, h)
      }
    }
    drawLive(ctx, this.layout, this.palette, this.theme, frames, m)
    const px = ctx.getImageData(0, 0, SIZE, SIZE)
    toScreenColors(px.data)
    ctx.putImageData(px, 0, 0)
  }
}

