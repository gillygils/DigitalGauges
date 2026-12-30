// Turns a design studio scene into a face file (.dgf) for the gauge.
// From the firmware's tools/export_face.ts, with freely placed parts added.
import { reach } from './bands.ts'
import { crc32 } from './crc.ts'
import type { OwnColor } from './items.ts'
import { charWidth, fontSpec, type FontId } from './fonts.ts'
import { SIZE, buildLayout } from './layout.ts'
import { digitHeight, drawFace, drawStatics, newCanvas } from './render.ts'
import { activeReadings, type Palette, type Scene, type Theme } from './scene.ts'
import { sourceOf, getUnit, nameInText } from './sources.ts'

/** Limits the gauge's own reader checks (firmware/gauge/face.h). */
const MAX_BYTES = 0x140000
const MAX_PARTS = 20
const MAX_PICTURE_WIDTH = 2048
const NAME_BYTES = 39

const THEMES: Theme[] = ['day', 'night']
const CHARS = '0123456789-.'

/** Pixels as RGB565, low byte first. */
function rgb565(px: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(px.length / 2)
  for (let i = 0, o = 0; i < px.length; i += 4, o += 2) {
    const v = ((px[i] & 0xf8) << 8) | ((px[i + 1] & 0xfc) << 3) | (px[i + 2] >> 3)
    out[o] = v & 255
    out[o + 1] = v >> 8
  }
  return out
}

interface Mask { format: 'a4'; w: number; h: number; bytes: Uint8Array; glyphs?: Record<string, [number, number]> }

/** The opacity of whatever `draw` paints, at 4 bits per pixel. */
function mask(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Mask {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  draw(ctx)
  const px = ctx.getImageData(0, 0, w, h).data
  const row = Math.ceil(w / 2)
  const bytes = new Uint8Array(row * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = Math.round(px[(y * w + x) * 4 + 3] / 17)
      bytes[y * row + (x >> 1)] |= x & 1 ? v : v << 4
    }
  return { format: 'a4', w, h, bytes }
}

/** The gauge keeps 39 bytes of a name, and a cut must not split a letter. */
export function faceName(name: string): string {
  let out = ''
  for (const ch of name) {
    if (new TextEncoder().encode(out + ch).length > NAME_BYTES) break
    out += ch
  }
  return out.trim() || 'Untitled'
}

/** Why the gauge would refuse this design, or null. */
export function faceProblem(scene: Scene): string | null {
  const { live } = buildLayout(scene)
  const readings = activeReadings(scene)
  const nameOf = (i: number) => sourceOf(readings[i]).name
  if (!live.length) return 'This design shows no readings yet. Add a number, dial or bar.'
  if (live.length > MAX_PARTS) return `This design has ${live.length} moving parts, and the gauge can draw ${MAX_PARTS}. A warning word counts once for HIGH, once for LOW and once for NO DATA.`
  for (const p of live) {
    // A failed sensor must never pass for a real zero.
    if (!live.some((q) => q.reading === p.reading && (q.type === 'number' || q.type === 'nodata')))
      return `If the ${nameInText(sourceOf(readings[p.reading]))} sensor fails, this design would not say so. Add a number, or a warning word that shows NO DATA.`
    if (p.type === 'number' && [...CHARS].reduce((w, ch) => w + charWidth(ch, p.size, p.font), 0) > MAX_PICTURE_WIDTH)
      return `The ${nameOf(p.reading)} number is too large for the gauge. Make it smaller.`
  }
  return null
}

/** What a gauge with an older program makes of this face's colors. `refuses` means it cannot take the face at all. */
export function olderGauge(scene: Scene, known: string[] = []): 'fine' | 'plain' | 'refuses' {
  const { live } = buildLayout(scene)
  const readings = activeReadings(scene)
  const zones = (p: (typeof live)[number]) => p.type === 'number' && p.fixed ? 0 : (p.ranges?.length ?? 0) + (readings[p.reading].warnHigh !== null ? 1 : 0) + (readings[p.reading].warnLow !== null ? 1 : 0)
  // Programs that know "bands" also take 8 zones a part, and older ones 4.
  if (!known.includes('bands') && live.some((p) => zones(p) > 4)) return 'refuses'
  return live.some((p) => p.type === 'arc' && p.warn !== 'whole' && !known.includes(p.warn)) ? 'plain' : 'fine'
}

/** Throws a message for the user when the gauge could not show the design. */
export function exportFace(name: string, scene: Scene, image: CanvasImageSource | null = null): Uint8Array {
  const problem = faceProblem(scene)
  if (problem) throw new Error(problem)
  const layout = buildLayout(scene)
  const readings = activeReadings(scene)
  const [, measure] = newCanvas()
  const pictures: Record<string, { format: string; w: number; h: number; bytes: Uint8Array; glyphs?: Mask['glyphs'] }> = {}

  for (const theme of THEMES) {
    const [, ctx] = newCanvas()
    drawFace(ctx, scene, theme, image)
    drawStatics(ctx, layout, scene.colors[theme], theme)
    pictures[theme === 'day' ? 'bgDay' : 'bgNight'] =
      { format: 'rgb565', w: SIZE, h: SIZE, bytes: rgb565(ctx.getImageData(0, 0, SIZE, SIZE).data) }
  }

  const color = (role: keyof Palette) => ({ day: scene.colors.day[role].toUpperCase(), night: scene.colors.night[role].toUpperCase() })
  const ownOr = (own: OwnColor | undefined, role: keyof Palette) => (own ? { day: own.day.toUpperCase(), night: own.night.toUpperCase() } : color(role))
  const channel = (i: number) => `r${i}`

  /** One picture with all the digits. Each digit is centered in its own cell. */
  function digits(font: FontId, size: number): { id: string; above: number } {
    const id = `digits ${font} ${size}`
    measure.font = fontSpec(font, size)
    measure.textAlign = 'center'
    const boxes = [...CHARS].map((ch) => measure.measureText(ch))
    const up = Math.ceil(Math.max(...boxes.map((b) => b.actualBoundingBoxAscent)))
    const down = Math.ceil(Math.max(0, ...boxes.map((b) => b.actualBoundingBoxDescent)))
    if (!pictures[id]) {
      const glyphs: Mask['glyphs'] = {}
      let w = 0
      for (const ch of CHARS) {
        glyphs[ch] = [w, charWidth(ch, size, font)]
        w += glyphs[ch][1]
      }
      pictures[id] = { ...mask(w, up + down, (ctx) => {
        ctx.font = fontSpec(font, size)
        ctx.textAlign = 'center'
        for (const ch of CHARS) {
          const [x, cell] = glyphs[ch]
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, 0, cell, up + down)
          ctx.clip()
          ctx.fillText(ch, x + cell / 2, up)
          ctx.restore()
        }
      }), glyphs }
    }
    return { id, above: up }
  }

  function words(font: FontId, size: number, text: string): { id: string; w: number; h: number; up: number } {
    const id = `${text} ${font} ${size}`
    measure.font = fontSpec(font, size)
    measure.textAlign = 'center'
    const b = measure.measureText(text)
    const side = Math.ceil(Math.max(b.actualBoundingBoxLeft, b.actualBoundingBoxRight)) + 1
    const up = Math.ceil(b.actualBoundingBoxAscent) + 1
    const down = Math.ceil(Math.max(0, b.actualBoundingBoxDescent)) + 1
    pictures[id] ??= mask(side * 2, up + down, (ctx) => {
      ctx.font = fontSpec(font, size)
      ctx.textAlign = 'center'
      ctx.fillText(text, side, up)
    })
    return { id, w: side * 2, h: up + down, up }
  }

  const elements = layout.live.map((p) => {
    const r = readings[p.reading]
    const zones = [
      // The first zone that fits wins, so a color range goes before the warnings.
      ...(p.ranges ?? []).map((x) => ({ ...reach(x, r), color: { day: x.color.day.toUpperCase(), night: x.color.night.toUpperCase() } })),
      ...(r.warnHigh !== null ? [{ from: r.warnHigh, to: 1e9, color: color('warn') }] : []),
      ...(r.warnLow !== null ? [{ from: -1e9, to: r.warnLow, color: color('warn') }] : []),
    ]
    const base = { type: p.type, channel: channel(p.reading) }
    if (p.type === 'needle')
      return { ...base, cx: p.center[0], cy: p.center[1], min: p.min, max: p.max, startDeg: p.start, sweepDeg: p.sweep,
        tail: p.tail, length: p.length, baseWidth: p.baseWidth, tipWidth: p.tipWidth, color: ownOr(p.own, 'live'), zones,
        cap: { r: p.capR, color: color('marks'), inner: { r: p.capR - (p.capR > 15 ? 4 : 3), color: color('face') } } }
    if (p.type === 'arc') {
      const wide = p.look?.marker !== undefined
      return { ...base, cx: p.center[0], cy: p.center[1], min: p.min, max: p.max, startDeg: p.start, sweepDeg: p.sweep,
        rInner: Math.max(0, p.rInner - (wide ? 5 : 0)), rOuter: p.rOuter + (wide ? 3 : 0), color: ownOr(p.own, 'live'), zones,
        ...(p.look ? { look: p.look } : {}), ...(p.warn === 'whole' ? {} : { warn: p.warn }) }
    }
    if (p.type === 'number') {
      const f = digits(p.font, p.size)
      const middle = digitHeight(measure, p.font, p.size) / 2
      return { ...base, x: p.x, y: Math.round(p.y + middle - f.above), align: 'center', font: f.id,
        decimals: p.decimals, maxChars: p.maxChars, color: ownOr(p.own, 'number'), zones: p.fixed ? [] : zones }
    }
    const t = words(p.font, p.size, p.text)
    const middle = digitHeight(measure, p.font, p.size) / 2
    const at = { x: Math.round(p.x - t.w / 2), y: Math.round(p.y + middle - t.up), image: t.id, color: color('warn') }
    if (p.type === 'nodata') return { ...base, ...at }
    const gap = (r.max - r.min) * 0.02
    return { ...base, ...at, ...(p.above !== undefined
      ? { above: p.above, clearBelow: p.above - gap } : { below: p.below, clearAbove: p.below! + gap }) }
  })

  let offset = 0
  const assets: Record<string, object> = {}
  for (const [id, { bytes, ...rest }] of Object.entries(pictures)) {
    assets[id] = { ...rest, offset, length: bytes.length }
    offset += Math.ceil(bytes.length / 4) * 4
  }
  const layoutBytes = new TextEncoder().encode(JSON.stringify({
    name: faceName(name),
    screen: { w: SIZE, h: SIZE },
    background: { day: 'bgDay', night: 'bgNight' },
    channels: Object.fromEntries(readings.map((r, i) => {
      const unit = getUnit(sourceOf(r), r.unit)
      return [channel(i), { source: r.source, scale: unit.scale, offset: unit.offset,
        // The gauge cannot know a range for made-up readings of this one.
        ...(r.custom ? { demo: [r.min, r.max] } : {}) }]
    })),
    elements,
    assets,
  }))

  const assetStart = Math.ceil((32 + layoutBytes.length) / 4) * 4
  if (assetStart + offset > MAX_BYTES) throw new Error('This design is too big for the gauge. Use smaller numbers, or fewer kinds of lettering.')
  const file = new Uint8Array(assetStart + offset)
  file.set(layoutBytes, 32)
  for (const [id, p] of Object.entries(pictures)) file.set(p.bytes, assetStart + (assets[id] as { offset: number }).offset)
  file.set(new TextEncoder().encode('DGF1'))
  const head = new DataView(file.buffer)
  head.setUint16(4, 1, true)
  head.setUint16(6, 32, true)
  head.setUint32(8, file.length, true)
  head.setUint32(16, 32, true)
  head.setUint32(20, layoutBytes.length, true)
  head.setUint32(24, assetStart, true)
  head.setUint32(28, offset, true)
  head.setUint32(12, crc32(file.subarray(32)), true)
  return file
}
