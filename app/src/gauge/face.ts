// Turns a design studio scene into a face file (.dgf) for the gauge.
// From the firmware's tools/export_face.ts, with freely placed parts added.
import type { Art } from './animation.ts'
import { colorsOf, packArt } from './art.ts'
import { compareVersions } from '../link/version.ts'
import { nearest, pickColors, toHex } from './quantize.ts'
import { reach } from './bands.ts'
import { crc32 } from './crc.ts'
import type { OwnColor } from './items.ts'
import { charWidth, fontSpec, type FontId } from './fonts.ts'
import { SIZE, buildLayout, type LivePart, type Worn } from './layout.ts'
import { digitHeight, drawFace, drawOver, drawStatics, newCanvas } from './render.ts'
import { activeReadings, type Palette, type Scene, type Theme } from './scene.ts'
import { sourceOf, getUnit, nameInText } from './sources.ts'

/** Limits the gauge's own reader checks (firmware/gauge/face.h). */
export const MAX_BYTES = 0x140000
const MAX_PARTS = 20
/** Programs that know animated faces take more. */
const MAX_ANIMATED_PARTS = 24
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
  const { live, clips = [] } = buildLayout(scene)
  const readings = activeReadings(scene)
  const nameOf = (i: number) => sourceOf(readings[i]).name
  if (!live.length) return 'This design shows no readings yet. Add a number, dial or bar.'
  // Each of the user's animations may need a second part, for the lettering on top of it.
  const most = (scene.kind === 'animated' || clips.length ? MAX_ANIMATED_PARTS : MAX_PARTS) - clips.length * 2
  if (live.length > most) return `This design has ${live.length} moving parts, and the gauge can draw ${most}. A warning word counts once for HIGH, once for LOW and once for NO DATA.`
  for (const p of live) {
    // A failed sensor must never pass for a real zero.
    if (!live.some((q) => q.reading === p.reading && (q.type === 'number' || q.type === 'nodata')))
      return `If the ${nameInText(sourceOf(readings[p.reading]))} sensor fails, this design would not say so. Add a number, or a warning word that shows NO DATA.`
    if (p.type === 'number' && [...CHARS].reduce((w, ch) => w + charWidth(ch, p.size, p.font) + 2 * (p.outline ?? 0), 0) > MAX_PICTURE_WIDTH)
      return `The ${nameOf(p.reading)} number is too large for the gauge. Make it smaller.`
  }
  return null
}

/** What the gauge says it knows. Older programs leave these out. */
export interface Known { version?: string; warnStyles?: string[]; parts?: string[]; extras?: string[] }
const ANIMATED = '1.5.0'

/** Why a gauge with an older program cannot take this face at all, or null. */
export function tooNew(scene: Scene, known: Known): string | null {
  const update = 'Update the gauge program first.'
  const { live } = buildLayout(scene)
  const readings = activeReadings(scene)
  // Older ones have some of the parts, but decide in another way what is there, or take only large backgrounds.
  if (scene.kind === 'animated' && !(compareVersions(known.version ?? '0', ANIMATED) >= 0 && live.every((p) => (known.parts ?? []).includes(p.type === 'label' ? 'alert' : p.type))))
    return `The program on your gauge cannot show animated faces yet. They need version ${ANIMATED} or newer. ${update}`
  if (scene.kind !== 'animated' && scene.clips.length && !(compareVersions(known.version ?? '0', ANIMATED) >= 0 && known.parts?.includes('sprite')))
    return `The program on your gauge cannot show your own animations yet. They need version ${ANIMATED} or newer. ${update}`
  if (live.some((p) => p.type === 'pointer') && !known.parts?.includes('pointer')) return `The program on your gauge only knows the plain needle. Other shapes need version ${ANIMATED} or newer. ${update} Or use the plain needle.`
  // Programs that know "bands" also take 8 zones a part, and older ones 4.
  const zones = (p: (typeof live)[number]) => p.type === 'number' && p.fixed ? 0 : (p.ranges?.length ?? 0) + (readings[p.reading].warnHigh !== null ? 1 : 0) + (readings[p.reading].warnLow !== null ? 1 : 0)
  if (!known.warnStyles?.includes('bands') && live.some((p) => zones(p) > 4)) return `This face has more color ranges than the program on your gauge can take. ${update} Or use fewer ranges.`
  return null
}

/** Whether a gauge with an older program would show this face's bars in one color. */
export const plainBars = (scene: Scene, known: Known): boolean =>
  buildLayout(scene).live.some((p) => p.type === 'arc' && p.warn !== 'whole' && !known.warnStyles?.includes(p.warn))

const knowsOutlines = (known: Known) => !!known.extras?.includes('outline')
/** Whether a gauge with an older program would leave out the outline of the live number. The dial has its own in the picture. */
export const plainNumbers = (scene: Scene, known: Known): boolean => !knowsOutlines(known) && buildLayout(scene).live.some((p) => 'outline' in p && !!p.outline)

class TooBig extends Error {}

/** Throws a message for the user when the gauge could not show the design. */
export function exportFace(name: string, scene: Scene, image: CanvasImageSource | null = null, known?: Known): Uint8Array {
  try {
    return makeFile(name, scene, image, known, false)
  } catch (e) {
    // An animation needs much room. A face with few colors loses little in a smaller format, but a photo would.
    if (!(e instanceof TooBig) || scene.kind === 'animated' || !scene.clips.length || image) throw e
    return makeFile(name, scene, image, known, true)
  }
}

/** Pixels in the day and night colors at once, with 16 pairs at most. Pixels left out are see-through. */
function pairPicture([day, night]: ImageData[], x0: number, y0: number, w: number, h: number, there?: (i: number) => boolean) {
  const at = (x: number, y: number) => (y + y0) * SIZE + x + x0
  const pairs = new Map<string, number>(), some: number[][] = []
  const pairAt = (i: number) => [day.data[i * 4], day.data[i * 4 + 1], day.data[i * 4 + 2], night.data[i * 4], night.data[i * 4 + 1], night.data[i * 4 + 2]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y)
    if (there && !there(i)) continue
    const p = pairAt(i), key = String(p), seen = pairs.get(key) ?? 0
    pairs.set(key, seen + 1)
    // Large areas of one color count, but not so much that the edges get none.
    if (seen % 24 === 0) some.push(p)
  }
  const colors = pickColors(some.length > 12000 ? some.filter((_, i) => i % Math.ceil(some.length / 12000) === 0) : some, there ? 15 : 16)
  const row = Math.ceil(w / 2), bytes = new Uint8Array(row * h), known = new Map<string, number>()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y)
    if (there && !there(i)) continue
    const p = pairAt(i), key = String(p)
    let v = known.get(key)
    if (v === undefined) known.set(key, v = nearest(colors, p) + (there ? 1 : 0))
    bytes[y * row + (x >> 1)] |= x & 1 ? v : v << 4
  }
  const list = (from: number) => [...(there ? [null] : []), ...colors.map((c) => toHex(c.slice(from, from + 3)))]
  return { format: 'i4', w, h, frames: 1, colors: { day: list(0), night: list(3) }, bytes }
}

function makeFile(name: string, scene: Scene, image: CanvasImageSource | null, known: Known | undefined, small: boolean): Uint8Array {
  const problem = faceProblem(scene)
  if (problem) throw new Error(problem)
  const layout = buildLayout(scene)
  const readings = activeReadings(scene)
  const outlines = !known || knowsOutlines(known)
  const [, measure] = newCanvas()
  const pictures: Record<string, { format: string; w: number; h: number; bytes: Uint8Array; glyphs?: Mask['glyphs']; frames?: number; colors?: object }> = {}

  // Animated faces have a small picture behind them, with its own night colors.
  if (layout.base) pictures.bgDay = packArt(layout.base.art)
  const plain = layout.base ? [] : THEMES.map((theme) => {
    const [, ctx] = newCanvas()
    drawFace(ctx, scene, theme, image)
    drawStatics(ctx, layout, scene.colors[theme], theme)
    return ctx.getImageData(0, 0, SIZE, SIZE)
  })
  if (small) pictures.bgDay = pairPicture(plain, 0, 0, SIZE, SIZE)
  else plain.forEach((px, i) => { pictures[i ? 'bgNight' : 'bgDay'] = { format: 'rgb565', w: SIZE, h: SIZE, bytes: rgb565(px.data) } })

  // One picture is enough when night looks the same.
  const oneFace = !!layout.base || small || pictures.bgDay.bytes.every((b, i) => b === pictures.bgNight.bytes[i])
  if (oneFace) delete pictures.bgNight
  const picture = (art: Art): string => {
    // Pictures that differ only in their looks are one in the file. Those in other colors of the user are not in the same face.
    const key = art
    let id = arts.get(key)
    if (!id) {
      arts.set(key, id = `art ${arts.size + 1}`)
      pictures[id] = packArt(art)
    }
    return id
  }
  const arts = new Map<Art, string>()

  const color = (role: keyof Palette) => ({ day: scene.colors.day[role].toUpperCase(), night: scene.colors.night[role].toUpperCase() })
  const ownOr = (own: OwnColor | undefined, role: keyof Palette) => (own ? { day: own.day.toUpperCase(), night: own.night.toUpperCase() } : color(role))
  const channel = (i: number) => `r${i}`

  /** Gets ready to draw letters `pad` wider on every side, for the black edge behind them. */
  const thick = (ctx: CanvasRenderingContext2D, pad: number) => {
    if (!pad) return
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = pad * 2 - 2
    ctx.lineJoin = 'round'
  }
  const edgeOf = (p: { edge?: Record<Theme, string> }) => ({ day: p.edge?.day.toUpperCase() ?? '#000000', night: p.edge?.night.toUpperCase() ?? '#000000' })

  /** One picture with all the digits. Each digit is centered in its own cell. */
  function digits(font: FontId, size: number, pad = 0): { id: string; above: number } {
    const id = `digits ${font} ${size}${pad ? ` edge ${pad}` : ''}`
    measure.font = fontSpec(font, size)
    measure.textAlign = 'center'
    const boxes = [...CHARS].map((ch) => measure.measureText(ch))
    const up = Math.ceil(Math.max(...boxes.map((b) => b.actualBoundingBoxAscent)))
    const down = Math.ceil(Math.max(0, ...boxes.map((b) => b.actualBoundingBoxDescent)))
    if (!pictures[id]) {
      const glyphs: Mask['glyphs'] = {}
      let w = 0
      for (const ch of CHARS) {
        glyphs[ch] = [w, charWidth(ch, size, font) + 2 * pad]
        w += glyphs[ch][1]
      }
      pictures[id] = { ...mask(w, up + down + 2 * pad, (ctx) => {
        ctx.font = fontSpec(font, size)
        ctx.textAlign = 'center'
        thick(ctx, pad)
        for (const ch of CHARS) {
          const [x, cell] = glyphs[ch]
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, 0, cell, up + down + 2 * pad)
          ctx.clip()
          if (pad) ctx.strokeText(ch, x + cell / 2, up + pad)
          ctx.fillText(ch, x + cell / 2, up + pad)
          ctx.restore()
        }
      }), glyphs }
    }
    return { id, above: up }
  }

  function words(font: FontId, size: number, text: string, pad = 0): { id: string; w: number; h: number; up: number } {
    const id = `${text} ${font} ${size}${pad ? ` edge ${pad}` : ''}`
    measure.font = fontSpec(font, size)
    measure.textAlign = 'center'
    const b = measure.measureText(text)
    const side = Math.ceil(Math.max(b.actualBoundingBoxLeft, b.actualBoundingBoxRight)) + 1
    const up = Math.ceil(b.actualBoundingBoxAscent) + 1
    const down = Math.ceil(Math.max(0, b.actualBoundingBoxDescent)) + 1
    pictures[id] ??= mask(side * 2 + 2 * pad, up + down + 2 * pad, (ctx) => {
      ctx.font = fontSpec(font, size)
      ctx.textAlign = 'center'
      thick(ctx, pad)
      if (pad) ctx.strokeText(text, side + pad, up + pad)
      ctx.fillText(text, side + pad, up + pad)
    })
    return { id, w: side * 2, h: up + down, up }
  }

  const looksOf = (looks: Worn[]) => looks.length ? { looks: looks.map((l) => ({ ...l.show, colors: colorsOf(l.art) })) } : {}
  /** The dial and words again, on top of an animation that covers them. */
  const covers = layout.clips?.length ? THEMES.map((theme, i) => drawOver(layout, scene.colors[theme], theme, plain[i])) : []
  const covered = (i: number) => covers.some((c) => c.data[i * 4 + 3] > 0)
  const onTop = (layout.clips ?? []).flatMap((p, k) => {
    let [x0, y0, x1, y1] = [SIZE, SIZE, -1, -1]
    for (let y = Math.max(0, p.y); y < Math.min(SIZE, p.y + p.art.h * p.art.scale); y++) for (let x = Math.max(0, p.x); x < Math.min(SIZE, p.x + p.art.w * p.art.scale); x++) if (covered(y * SIZE + x)) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    if (x1 < x0) return []
    pictures[`over ${k}`] = pairPicture(covers, x0, y0, x1 - x0 + 1, y1 - y0 + 1, covered)
    return [{ type: 'sprite', channel: channel(p.reading), ...(p.show ? { show: p.show } : {}), image: `over ${k}`, x: x0, y: y0, scale: 1, fps: 0 }]
  })
  const elementOf = (p: LivePart) => {
    const r = readings[p.reading]
    const zones = [
      // The first zone that fits wins, so a color range goes before the warnings.
      ...(p.ranges ?? []).map((x) => ({ ...reach(x, r), color: { day: x.color.day.toUpperCase(), night: x.color.night.toUpperCase() } })),
      ...(r.warnHigh !== null ? [{ from: r.warnHigh, to: 1e9, color: color('warn') }] : []),
      ...(r.warnLow !== null ? [{ from: -1e9, to: r.warnLow, color: color('warn') }] : []),
    ]
    const base = { type: p.type, channel: channel(p.reading), ...(p.show ? { show: p.show } : {}), ...(p.flash ? { flash: p.flash } : {}) }
    if (p.type === 'sprite') return { ...base, image: picture(p.art), ...looksOf(p.looks), x: p.x, y: p.y, scale: p.art.scale, fps: p.fps ?? 0, ...(p.through ? { frameBy: p.through } : {}), ...(p.travel ? { travel: p.travel } : {}) }
    if (p.type === 'pointer') return { ...base, image: picture(p.art), ...looksOf(p.looks), cx: p.center[0], cy: p.center[1], pivot: p.pivot, scale: p.art.scale,
      min: p.min, max: p.max, startDeg: p.start, sweepDeg: p.sweep,
      ...(p.reveal ? { reveal: { image: picture(p.reveal.art), x: p.reveal.x, y: p.reveal.y, ...looksOf(p.reveal.looks) } } : {}) }
    if (p.type === 'fill') return { ...base, min: p.min, max: p.max, top: p.top, bottom: p.bottom, wave: p.wave, bubbles: p.bubbles, color: ownOr(p.own, 'live'),
      zones: zones.map((z) => ({ ...z, color: ownOr(p.warnColor, 'warn') })) }
    if (p.type === 'particles') return { ...base, motion: p.motion, count: p.count, cx: p.x, cy: p.y, ...(p.reach ? { reach: p.reach } : {}), color: ownOr(p.own, 'live') }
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
        decimals: p.decimals, maxChars: p.maxChars, color: ownOr(p.own, 'number'), zones: p.fixed ? [] : zones,
        ...(p.outline && outlines ? { outline: { font: digits(p.font, p.size, p.outline).id, pad: p.outline, color: edgeOf(p) } } : {}) }
    }
    const t = words(p.font, p.size, p.text)
    const middle = digitHeight(measure, p.font, p.size) / 2
    const at = { x: Math.round(p.x - t.w / 2), y: Math.round(p.y + middle - t.up), image: t.id, color: ownOr(p.own, 'warn'),
      ...(p.outline && outlines ? { outline: { image: words(p.font, p.size, p.text, p.outline).id, pad: p.outline, color: edgeOf(p) } } : {}) }
    if (p.type === 'nodata') return { ...base, ...at }
    // The gauge has no part for plain words, so they are a warning that is always on.
    if (p.type === 'label') return { ...base, type: 'alert', ...at, above: -1e9 }
    const gap = (r.max - r.min) * 0.02
    return { ...base, ...at, ...(p.above !== undefined
      ? { above: p.above, clearBelow: p.above - gap } : { below: p.below, clearAbove: p.below! + gap }) }
  }
  const elements = [...(layout.clips ?? []).map(elementOf), ...onTop, ...layout.live.map(elementOf)]

  const backgrounds = layout.backdrops?.map((b) => ({ channel: channel(0), image: picture(b.art), show: b.show, ...looksOf(b.looks) }))
  let offset = 0
  const assets: Record<string, object> = {}
  for (const [id, { bytes, ...rest }] of Object.entries(pictures)) {
    assets[id] = { ...rest, offset, length: bytes.length }
    offset += Math.ceil(bytes.length / 4) * 4
  }
  const layoutBytes = new TextEncoder().encode(JSON.stringify({
    name: faceName(name),
    screen: { w: SIZE, h: SIZE },
    background: { day: 'bgDay', ...(oneFace ? {} : { night: 'bgNight' }), ...(layout.base?.looks.length ? { channel: channel(0), ...looksOf(layout.base.looks) } : {}) },
    ...(backgrounds?.length ? { backgrounds } : {}),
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
  if (assetStart + offset > MAX_BYTES) throw new TooBig(`This face is ${((assetStart + offset) / 1048576).toFixed(2)} MB, and the gauge can take ${(MAX_BYTES / 1048576).toFixed(2)}. ${scene.kind !== 'animated' && scene.clips.length ? `Use a shorter animation or less detail${image ? ', or remove the face picture' : ''}.` : scene.kind === 'animated' ? 'Choose the Condensed lettering, which is smaller.' : 'Use smaller numbers, or fewer kinds of lettering.'}`)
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
