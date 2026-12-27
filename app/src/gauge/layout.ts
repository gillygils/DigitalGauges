// Turns scene settings into a list of parts at exact pixel positions.
// `statics` get baked into the background picture. `live` parts are what the
// gauge draws itself, using the same fields as the draft face file.
import { getFont, textWidth, wordsFont, type FontId } from './fonts.ts'
import type { BarStyle, Palette, Reading, Scene, Style } from './scene.ts'
import { getSource, getUnit } from './sources.ts'

export const SIZE = 480
export const C = SIZE / 2
export const START = 135
export const SWEEP = 270

export type Role = keyof Palette
export type Point = [number, number]
const MIDDLE: Point = [C, C]

export type StaticPart =
  | { type: 'arc'; r0: number; r1: number; from: number; to: number; color: Role; alpha?: number; center?: Point; look?: BarLook }
  | { type: 'tick'; center?: Point; r0: number; r1: number; angle: number; width: number; color: Role }
  | { type: 'line'; x0: number; y0: number; x1: number; y1: number; width: number; color: Role; alpha?: number }
  | { type: 'text'; x: number; y: number; size: number; text: string; color: Role; id: string; font: FontId }

/** Splits a bar into equal pieces, or shows only a short piece at the value. */
export interface BarLook { segments?: number; gap?: number; marker?: number }

export interface Zone { from: number; to: number }

/** `reading` is the place of the part's reading in the scene. */
export type LivePart = { reading: number } & (
  | { type: 'needle'; center: Point; min: number; max: number; tail: number; length: number; baseWidth: number; tipWidth: number; capR: number }
  /** A negative sweep fills counterclockwise. */
  | { type: 'arc'; min: number; max: number; start: number; sweep: number; rInner: number; rOuter: number; look?: BarLook }
  | { type: 'number'; x: number; y: number; size: number; decimals: number; maxChars: number; font: FontId }
  | { type: 'alert'; x: number; y: number; size: number; text: string; above?: number; below?: number; font: FontId }
  | { type: 'nodata'; x: number; y: number; size: number; text: string; font: FontId }
)

export interface Layout {
  statics: StaticPart[]
  live: LivePart[]
}

export const valueToAngle = (v: number, min: number, max: number, start = START, sweep = SWEEP): number =>
  start + sweep * Math.min(1, Math.max(0, (v - min) / (max - min)))

export const polar = (angle: number, r: number, [cx, cy]: Point = MIDDLE): Point => {
  const a = (angle * Math.PI) / 180
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
}

/** Dial label positions. The top value is added only if the steps land on it. */
export function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = []
  const n = Math.floor((max - min) / step + 1e-6)
  for (let i = 0; i <= n; i++) out.push(Number((min + i * step).toFixed(6)))
  return out
}

export const formatValue = (v: number, decimals: number): string => {
  const t = v.toFixed(decimals)
  return Number(t) === 0 ? t.replace('-', '') : t
}

const widest = (s: Reading): string =>
  [s.min, s.max].map((v) => formatValue(v, s.decimals)).sort((a, b) => textWidth(b, 100, s.font) - textWidth(a, 100, s.font))[0]

/** Largest size at which the longest value fits. The size limit is for a font with normal height. */
function fitNumber(s: Reading, maxWidth: number, maxSize: number): number {
  let size = Math.floor((maxSize * 0.7) / getFont(s.font).height)
  while (size > 16 && textWidth(widest(s), size, s.font) > maxWidth) size -= 1
  return size
}

const zonesOf = (s: Reading): Zone[] => [
  ...(s.warnHigh !== null ? [{ from: s.warnHigh, to: s.max }] : []),
  ...(s.warnLow !== null ? [{ from: s.min, to: s.warnLow }] : []),
]

/** Largest text size up to `max` that keeps wording inside a width. */
const fitText = (text: string, font: FontId, max: number, width: number): number =>
  Math.max(12, Math.min(max, Math.floor(width / (Math.max(1, text.length) * getFont(font).capital))))

/** The empty track, the live bar and the limit marks of a digital gauge. */
function barParts(s: Reading, reading: number, start: number, sweep: number, rInner: number, rOuter: number): { statics: StaticPart[]; live: LivePart[] } {
  if (s.bar === 'none') return { statics: [], live: [] }
  const r0 = s.bar === 'thin' ? rOuter - 9 : rInner
  // Pieces keep the same size on a short bar and on a long one.
  const pieces = (deg: number, gap: number): BarLook => ({ segments: Math.round(Math.abs(sweep) / deg), gap })
  const looks: Partial<Record<BarStyle, BarLook>> = { segments: pieces(9, 2), fine: pieces(3.4, 1.7), marker: { marker: 7 } }
  const look = looks[s.bar]
  const at = (v: number) => valueToAngle(v, s.min, s.max, start, sweep)
  return {
    statics: [
      { type: 'arc', r0, r1: rOuter, from: start, to: start + sweep, color: 'marks', alpha: 0.16, look: s.bar === 'marker' ? undefined : look },
      ...zonesOf(s).map((z): StaticPart => ({ type: 'arc', r0: r0 - 9, r1: r0 - 4, from: at(z.from), to: at(z.to), color: 'warn' })),
    ],
    live: [{ type: 'arc', reading, min: s.min, max: s.max, start, sweep, rInner: r0, rOuter, look }],
  }
}

const alertParts = (s: Reading, reading: number, x: number, y: number, size: number, font = wordsFont(s.font)): LivePart[] => [
  ...(s.warnHigh !== null ? [{ type: 'alert', reading, x, y, size, font, text: 'HIGH', above: s.warnHigh } as const] : []),
  ...(s.warnLow !== null ? [{ type: 'alert', reading, x, y, size, font, text: 'LOW', below: s.warnLow } as const] : []),
]

export const buildLayout = (scene: Scene): Layout =>
  scene.kind === 'quad' ? quadLayout(scene) : singleLayout(scene)

/** Which quarter of the screen a point is in, in the order of `Scene.quad`. */
export const quarterAt = (x: number, y: number): number => (y < C ? 0 : 2) + (x < C ? 0 : 1)

/** Half the distance between the centers of two small dials. */
const DIAL_OFFSET = 98

/** A small dial for one quarter. A combo swaps the dial labels for a number. */
function smallDial(s: Reading, reading: number, style: Style, statics: StaticPart[], live: LivePart[]) {
  const unit = getUnit(getSource(s.source), s.unit)
  const cx = C + (reading % 2 ? 1 : -1) * DIAL_OFFSET
  const cy = C + (reading < 2 ? -1 : 1) * DIAL_OFFSET
  const center: Point = [cx, cy]
  const font = wordsFont(s.font)
  const { capital } = getFont(font)
  const zones = zonesOf(s)
  const at = (v: number) => valueToAngle(v, s.min, s.max)
  const color = (v: number): Role => (zones.some((z) => v >= z.from && v <= z.to) ? 'warn' : 'marks')
  const text = (id: string, t: string, x: number, y: number, size: number, c: Role = 'marks') => {
    if (t) statics.push({ type: 'text', id, text: t, x: cx + x, y: cy + y, size, color: c, font })
  }
  for (const z of zones) statics.push({ type: 'arc', center, r0: 88, r1: 94, from: at(z.from), to: at(z.to), color: 'warn' })
  const majors = ticks(s.min, s.max, s.step)
  for (const v of ticks(s.min, s.max, s.step / 2)) {
    const isMajor = majors.some((m) => Math.abs(m - v) < s.step / 100)
    statics.push({ type: 'tick', center, r0: isMajor ? 75 : 81, r1: 88, angle: at(v), width: isMajor ? 4 : 2, color: color(v) })
  }
  live.push({ type: 'needle', reading, center, min: s.min, max: s.max, tail: 14, length: 78, baseWidth: 9, tipWidth: 3, capR: 10 })

  const unitName = unit.divideLabels ? '' : unit.label
  if (style === 'combo') {
    const name = [s.label.trim(), unitName].filter(Boolean).join(' ')
    text(`name ${reading}`, name, 0, -45, fitText(name, font, 24, 118))
    live.push({ type: 'number', reading, x: cx, y: cy + 64, font: s.font, size: fitNumber(s, 100, 60), decimals: s.decimals, maxChars: widest(s).length })
    live.push(...alertParts(s, reading, cx, cy + 27, Math.min(26, Math.round(13.5 / capital))))
    return
  }
  // Only every second or third step is labeled, so the labels can stay large.
  const every = Math.ceil((majors.length - 1) / 4)
  const size = Math.min(24, Math.round(13.6 / getFont(font).digit))
  majors.filter((_, i) => i % every === 0).forEach((v) => {
    const t = String(Number((v / (unit.divideLabels ?? 1)).toFixed(3)))
    const [x, y] = polar(at(v), 73 - size * 0.4 - textWidth(t, size, font) * 0.25, [0, 0])
    text(`label ${t}`, t, x, y, size, color(v))
  })
  text(`name ${reading}`, s.label.trim(), 0, 78, fitText(s.label.trim(), font, 24, 84))
  text(`unit ${reading}`, unit.label, 0, 56, fitText(unit.label, font, 18, 46))
  live.push(...alertParts(s, reading, cx, cy - 20, Math.min(24, Math.round(12.5 / capital))))
  live.push({ type: 'nodata', reading, x: cx, y: cy - 20, size: Math.min(32, Math.round(15 / getFont(font).minus)), text: '--', font })
}

/**
 * Four readings, each in its own style. A digital quarter has a large number
 * near the center, and a bar on the rim that rises with the value.
 */
function quadLayout({ quad, quadStyles }: Scene): Layout {
  // Small dials already separate themselves.
  const statics: StaticPart[] = !quadStyles.includes('digital') ? [] : [
    { type: 'line', x0: C - 190, y0: C, x1: C + 190, y1: C, width: 2, color: 'marks', alpha: 0.35 },
    { type: 'line', x0: C, y0: C - 190, x1: C, y1: C + 190, width: 2, color: 'marks', alpha: 0.35 },
  ]
  const live: LivePart[] = []
  // From the lower end of each quarter of the rim to its upper end.
  const bars = [[184, 82], [356, -82], [94, 82], [86, -82]]
  quad.forEach((s, reading) => {
    if (quadStyles[reading] !== 'digital') return smallDial(s, reading, quadStyles[reading], statics, live)
    const font = wordsFont(s.font)
    const unit = getUnit(getSource(s.source), s.unit)
    const [start, sweep] = bars[reading]
    const sx = reading % 2 ? 1 : -1
    const sy = reading < 2 ? -1 : 1
    const bar = barParts(s, reading, start, sweep, 214, 234)
    statics.push(...bar.statics)
    live.push(...bar.live)
    const name = [s.label.trim(), unit.divideLabels ? '' : unit.label].filter(Boolean).join(' ')
    if (name) statics.push({ type: 'text', id: `name ${reading}`, text: name, x: C + sx * 82, y: C + sy * 119,
      font, size: fitText(name, font, 28, 144), color: 'marks' })
    live.push({ type: 'number', reading, x: C + sx * 92, y: C + sy * 62, font: s.font, size: fitNumber(s, 164, 96),
      decimals: s.decimals, maxChars: widest(s).length })
    live.push(...alertParts(s, reading, C + sx * 48, C + sy * 160, Math.min(36, Math.round(18.7 / getFont(font).capital))))
  })
  return { statics, live }
}

function singleLayout({ single: s, style }: Scene): Layout {
  const font = wordsFont(s.font)
  const reading = 0
  const unit = getUnit(getSource(s.source), s.unit)
  const statics: StaticPart[] = []
  const live: LivePart[] = []
  const zones = zonesOf(s)

  const at = (v: number) => valueToAngle(v, s.min, s.max)
  const majors = ticks(s.min, s.max, s.step)
  const inZone = (v: number) => zones.some((z) => v >= z.from && v <= z.to)
  const labelText = (v: number) => String(Number((v / (unit.divideLabels ?? 1)).toFixed(3)))
  const text = (id: string, t: string, x: number, y: number, size: number, color: Role = 'marks') => {
    if (t) statics.push({ type: 'text', id, text: t, x, y, size, color, font })
  }
  const nameSize = (max: number, width: number) => fitText(s.label, font, max, width)

  if (style === 'digital') {
    const bar = barParts(s, reading, START, SWEEP, 200, 230)
    statics.push(...bar.statics)
    live.push(...bar.live)
    if (s.bar !== 'none') for (const v of majors) {
      const r1 = s.bar === 'thin' ? 216 : 195
      statics.push({ type: 'tick', r0: r1 - 13, r1, angle: at(v), width: 3, color: inZone(v) ? 'warn' : 'marks' })
    }
    const endSize = Math.min(26, Math.round(17.7 / getFont(font).digit))
    // End labels sit just inside the ends of the bar.
    if (s.bar !== 'none') for (const [id, v, side] of [['min', s.min, -1], ['max', s.max, 1]] as const) {
      const w = textWidth(String(v), endSize, font)
      text(id, String(v), C + side * (118 - w / 2), 386, endSize, inZone(v) ? 'warn' : 'marks')
    }
    text('name', s.label, C, 126, nameSize(40, 190))
    // "x1000" describes dial labels, not the full number.
    text('unit', unit.divideLabels ? '' : unit.label, C, 340, 34)
    live.push({ type: 'number', reading, x: C, y: 236, font: s.font, size: s.bar === 'none' ? fitNumber(s, 400, 190) : fitNumber(s, 310, 170), decimals: s.decimals, maxChars: widest(s).length })
    live.push(...alertParts(s, reading, C, 422, Math.min(44, Math.round(31.7 / getFont(font).capital))))
    return { statics, live }
  }

  for (const z of zones) statics.push({ type: 'arc', r0: 224, r1: 235, from: at(z.from), to: at(z.to), color: 'warn' })
  const small = s.step / s.minor
  for (const v of ticks(s.min, s.max, small)) {
    const isMajor = majors.some((m) => Math.abs(m - v) < small / 100)
    statics.push({ type: 'tick', r0: isMajor ? 194 : 208, r1: 224, angle: at(v), width: isMajor ? 6 : 2,
      color: inZone(v) ? 'warn' : 'marks' })
  }
  // Labels shrink when there are many, or when they are long.
  const longest = Math.max(...majors.map((v) => labelText(v).length))
  const labelSize = Math.max(20, Math.min(42, Math.round(720 / (majors.length * longest * getFont(font).digit * 1.08 + 6))))
  for (const v of majors) {
    const [x, y] = polar(at(v), 190 - labelSize * 0.45 - longest * labelSize * getFont(font).digit * 0.235)
    text(`label ${labelText(v)}`, labelText(v), x, y, labelSize, inZone(v) ? 'warn' : 'marks')
  }

  if (style === 'combo') {
    text('name', s.label, C, 152, nameSize(34, 130))
    live.push({ type: 'needle', reading, center: MIDDLE, min: s.min, max: s.max, tail: 34, length: 188, baseWidth: 13, tipWidth: 4, capR: 24 })
    // The number uses the gap between the dial labels beside it.
    const y = 334
    const gap = Math.min(...statics.map((p) => p.type === 'text' && Math.abs(p.y - y) < 42 + p.size / 2
      ? Math.abs(p.x - C) - textWidth(p.text, p.size, font) / 2 : 100))
    live.push({ type: 'number', reading, x: C, y, font: s.font, size: fitNumber(s, 2 * (gap - 7), 92), decimals: s.decimals, maxChars: widest(s).length })
    if (unit.divideLabels) text('unit', unit.label, C, 184, 24)
    else text('unit', unit.label, C, 392, 28)
    live.push(...alertParts(s, reading, C, 434, Math.min(38, Math.round(27.4 / getFont(font).capital))))
  } else {
    text('name', s.label, C, 334, nameSize(42, 138))
    text('unit', unit.label, C, 378, 30)
    live.push({ type: 'needle', reading, center: MIDDLE, min: s.min, max: s.max, tail: 42, length: 200, baseWidth: 15, tipWidth: 4, capR: 28 })
    live.push(...alertParts(s, reading, C, 428, Math.min(44, Math.round(31.7 / getFont(font).capital))))
    live.push({ type: 'nodata', reading, x: C, y: 428, size: Math.min(34, Math.round(24.5 / getFont(font).capital)), text: 'NO DATA', font })
  }
  return { statics, live }
}

export interface AlertState { high: boolean; low: boolean }

/** Warnings use the newest reading, and clear 2% of the range past the limit. */
export function nextAlerts(prev: AlertState, v: number | null, s: Reading): AlertState {
  if (v === null) return { high: false, low: false }
  const gap = (s.max - s.min) * 0.02
  return {
    high: s.warnHigh !== null && v >= s.warnHigh - (prev.high ? gap : 0),
    low: s.warnLow !== null && v <= s.warnLow + (prev.low ? gap : 0),
  }
}
