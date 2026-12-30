// Turns scene settings into a list of parts at exact pixel positions.
// `statics` get baked into the background picture. `live` parts are what the
// gauge draws itself, using the same fields as the draft face file.
import { getFont, textWidth, wordsFont, type FontId } from './fonts.ts'
import { stageShow, type AnimatedPart, type Art, type Look, type Motion, type NumberShade, type Shade, type Show } from './animation.ts'
import { getAnimation } from './gallery-animated.ts'
import { clipArt, followOf, showOf } from './clips.ts'
import { SHAPED, needleArt, paintNeedle } from './needles.ts'
import { ownNeedle } from './ownneedle.ts'
import { resolve, tintArt, tintOf, wear } from './tints.ts'
import { reach, type Range } from './bands.ts'
import type { Item, ItemOf, OwnColor } from './items.ts'
import { PRESETS, activeReadings, stageGap, type BarStyle, type Outline, type Palette, type Reading, type Scene, type Style, type Theme, type WarnStyle } from './scene.ts'
import { sourceOf, getUnit } from './sources.ts'

export const SIZE = 480
export const C = SIZE / 2
export const START = 135
export const SWEEP = 270

export type Role = keyof Palette
export type Point = [number, number]
const MIDDLE: Point = [C, C]

export type StaticPart =
  | { type: 'arc'; r0: number; r1: number; from: number; to: number; color: Role; alpha?: number; center?: Point; look?: BarLook; own?: OwnColor }
  | { type: 'tick'; center?: Point; r0: number; r1: number; angle: number; width: number; color: Role }
  | { type: 'line'; x0: number; y0: number; x1: number; y1: number; width: number; color: Role; alpha?: number; own?: OwnColor }
  | { type: 'text'; x: number; y: number; size: number; text: string; color: Role; id: string; font: FontId; own?: OwnColor; outline?: number; edge?: Record<Theme, string> }

/** Splits a bar into equal pieces, or shows only a short piece at the value. */
export interface BarLook { segments?: number; gap?: number; marker?: number }

export interface Zone { from: number; to: number }

/** `reading` is the place of the part's reading in the scene. */
/** `ranges` are the colors this part takes from the reading's color ranges. */
/** The same picture in other colors, while the reading is in a range. */
export interface Worn { show: Show; art: Art }
export interface Picture { art: Art; looks: Worn[] }
export type LivePart = { reading: number; own?: OwnColor; ranges?: Range[]
  /** Only in animated faces: when it is there, how it blinks, and how it blinks. */
  show?: Show; flash?: number
  /** An edge this many pixels wide around numbers and words. Black unless `edge` has its color. */
  outline?: number; edge?: Record<Theme, string> } & (
  | { type: 'needle'; center: Point; min: number; max: number; start: number; sweep: number; tail: number; length: number; baseWidth: number; tipWidth: number; capR: number }
  /** A negative sweep fills counterclockwise. */
  | { type: 'arc'; center: Point; min: number; max: number; start: number; sweep: number; rInner: number; rOuter: number; look?: BarLook; warn: WarnStyle | 'bands'; low: number | null
      /** Where a high warning begins, for a bar that only changes past it. */
      limit: number | null }
  | { type: 'number'; fixed: boolean; min: number; max: number; x: number; y: number; size: number; decimals: number; maxChars: number; font: FontId }
  | { type: 'alert'; x: number; y: number; size: number; text: string; above?: number; below?: number; font: FontId }
  | { type: 'nodata'; x: number; y: number; size: number; text: string; font: FontId }
  /** Words without a limit, for animated faces. */
  | { type: 'label'; x: number; y: number; size: number; text: string; font: FontId }
  | { type: 'pointer'; art: Art; looks: Worn[]; center: Point; pivot: { x: number; y: number }; min: number; max: number; start: number; sweep: number
      reveal?: Picture & { x: number; y: number }
      /** Set for the needle of a dial. */ length?: number }
  | { type: 'sprite'; art: Art; looks: Worn[]; x: number; y: number; fps?: number; through?: { from: number; to: number }; travel?: { x: number; y: number; seconds: number } }
  | { type: 'fill'; min: number; max: number; top: number; bottom: number; wave: number; bubbles: number; warnColor: OwnColor }
  | { type: 'particles'; motion: Motion; count: number; x: number; y: number; reach?: number }
)

export interface Layout {
  statics: StaticPart[]
  live: LivePart[]
  /** Pictures that take the place of the face, in animated faces. */
  backdrops?: (Picture & { show: Show })[]
  /** The user's own animations, between the face and what is drawn on it. */
  clips?: Extract<LivePart, { type: 'sprite' }>[]
  /** The picture behind everything, in animated faces. */
  base?: Picture
  /** Whether that is only the face color. */
  plainBase?: boolean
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

export const widest = (s: Reading): string =>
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

/** The reading's color ranges, if this kind of part uses them. */
const rangesFor = (s: Reading, part: 'needle' | 'number' | 'strip' | 'bar'): Range[] | undefined =>
  s.bands?.list.length && (part === 'bar' ? s.bands.bar !== 'off' : s.bands[part]) ? s.bands.list : undefined

/** A strip in the colors of the ranges. It covers the warning marks where both apply. */
const strip = (s: Reading, at: (v: number) => number, center: Point, r0: number, r1: number): StaticPart[] =>
  [...(rangesFor(s, 'strip') ?? [])].reverse().flatMap((x) => {
    const { from, to } = reach(x, s)
    const [a, b] = [at(from), at(to)]
    return a === b ? [] : [{ type: 'arc', center, r0, r1, from: a, to: b, color: 'marks', own: x.color }]
  })

/** Largest text size up to `max` that keeps wording inside a width. */
const fitText = (text: string, font: FontId, max: number, width: number): number =>
  Math.max(10, Math.min(max, Math.floor(width / (Math.max(1, text.length) * getFont(font).capital))))

type Parts = { statics: StaticPart[]; live: LivePart[] }

/** Dimensions between those of a small dial (radius 94) and a full-size one (235). */
const between = (r: number, small: number, full: number) => small + ((full - small) * (r - 94)) / (235 - 94)

/** Needle proportions by length: length, tail, width at the base, width at the tip, cap. */
const NEEDLES = [[78, 14, 9, 3, 10], [188, 34, 13, 4, 24], [200, 42, 15, 4, 28]]
function needleShape(length: number) {
  const l = Math.min(200, length)
  const [a, b] = l <= 188 ? NEEDLES : NEEDLES.slice(1)
  const [tail, baseWidth, tipWidth, capR] = [1, 2, 3, 4].map((i) => a[i] + ((b[i] - a[i]) * (l - a[0])) / (b[0] - a[0]))
  return { length, tail, baseWidth, tipWidth, capR: Math.max(4, capR) }
}

/** The gauge can swap the colors of a picture for three ranges of its reading. */
export const NEEDLE_LOOKS = 3

/** The needle of a ready-made dial. */
const needleOf = (s: Reading, length: number) => (!s.needle || s.needle === 'plain' ? { needle: length } : { needle: Math.round(length * SHAPED), shape: s.needle })

/** What a needle needs from the whole face. */
type NeedleLook = Pick<Scene, 'colors' | 'needlePicture'>

function shapedNeedle(it: ItemOf<'dial'>, s: Reading, { colors: { day, night }, needlePicture }: NeedleLook): LivePart {
  const id = it.shape!
  const turns = { reading: it.reading, center: [it.x, it.y] as Point, min: s.min, max: s.max, start: it.start, sweep: it.sweep }
  if (id === 'own') return { type: 'pointer', ...turns, ...ownNeedle(needlePicture!, it.needle), looks: [] }
  const { art, pivot } = needleArt(id, it.needle)
  const paint = (c: Record<Theme, string>) => paintNeedle(id, art, [c.day, c.night])
  const warn = { day: day.warn, night: night.warn }
  // Every number up to the next one the gauge can tell apart still counts as the limit itself.
  const past = (v: number) => v + Math.max(1, Math.abs(v)) * 1e-6
  const looks = [
    ...(rangesFor(s, 'needle') ?? []).map((x) => ({ show: reach(x, s), color: x.color })),
    ...(s.warnHigh !== null ? [{ show: { from: s.warnHigh }, color: warn }] : []),
    ...(s.warnLow !== null ? [{ show: { to: past(s.warnLow) }, color: warn }] : []),
  ].slice(0, NEEDLE_LOOKS).map(({ show, color }): Worn => ({ show: { ...show, gap: 0 }, art: paint(color) }))
  return { type: 'pointer', ...turns, own: it.own, art: paint(it.own ?? { day: day.live, night: night.live }), looks, pivot, length: it.needle }
}

/** For placing words between the labels, where the needle does not matter. */
const MEASURE: NeedleLook = { get colors() { return PRESETS[0].colors }, needlePicture: null }

function dialParts(it: ItemOf<'dial'>, s: Reading, face: NeedleLook): Parts {
  const statics: StaticPart[] = []
  const { r, start, sweep } = it
  const center: Point = [it.x, it.y]
  const font = wordsFont(it.font)
  const zones = zonesOf(s)
  const at = (v: number) => valueToAngle(v, s.min, s.max, start, sweep)
  const color = (v: number): Role => (zones.some((z) => v >= z.from && v <= z.to) ? 'warn' : 'marks')
  const outer = r - between(r, 6, 11)
  if (it.zones) for (const z of zones) statics.push({ type: 'arc', center, r0: outer, r1: r, from: at(z.from), to: at(z.to), color: 'warn' })
  if (it.zones) statics.push(...strip(s, at, center, outer, r))
  const majors = ticks(s.min, s.max, s.step)
  const small = s.step / it.minor
  const inner = outer - between(r, 13, 30)
  if (it.marks) for (const v of ticks(s.min, s.max, small)) {
    const isMajor = majors.some((m) => Math.abs(m - v) < small / 100)
    statics.push({ type: 'tick', center, r0: isMajor ? inner : outer - between(r, 7, 16), r1: outer, angle: at(v),
      width: isMajor ? between(r, 4, 6) : 2, color: color(v) })
  }
  if (it.labelEvery) {
    const divide = getUnit(sourceOf(s), s.unit).divideLabels ?? 1
    const text = (v: number) => String(Number((v / divide).toFixed(3)))
    const size = it.labelSize
    const longest = Math.max(...majors.map((v) => text(v).length)) * size * getFont(font).digit
    majors.filter((_, i) => i % it.labelEvery === 0).forEach((v) => {
      const t = text(v)
      const [x, y] = polar(at(v), inner - between(r, 2, 4) - size * between(r, 0.4, 0.45) -
        between(r, textWidth(t, size, font) * 0.25, longest * 0.235), center)
      statics.push({ type: 'text', id: `label ${t}`, text: t, x, y, size, color: color(v), font })
    })
  }
  // A picture that got lost leaves the plain needle.
  if (it.needle && it.shape && it.shape !== 'plain' && (it.shape !== 'own' || face.needlePicture)) return { statics, live: [shapedNeedle(it, s, face)] }
  return { statics, live: it.needle
    ? [{ type: 'needle', reading: it.reading, own: it.own, ranges: rangesFor(s, 'needle'), center, min: s.min, max: s.max, start, sweep, ...needleShape(it.needle) }] : [] }
}

/** Inner edge of a bar. */
export const barInner = (it: ItemOf<'bar'>): number => it.r - (it.look === 'thin' ? 9 : Math.min(it.thick, it.r - 10))

/** The empty track, the live bar, the limit marks and the scale marks inside it. */
function barParts(it: ItemOf<'bar'>, s: Reading): Parts {
  const { start, sweep, r: r1 } = it
  const center: Point = [it.x, it.y]
  const r0 = barInner(it)
  // Pieces keep the same size on a short bar and on a long one.
  const pieces = (deg: number, gap: number): BarLook => ({ segments: Math.round(Math.abs(sweep) / deg), gap })
  const looks: Partial<Record<BarStyle, BarLook>> = { segments: pieces(9, 2), fine: pieces(3.4, 1.7), marker: { marker: 7 } }
  const look = looks[it.look]
  const at = (v: number) => valueToAngle(v, s.min, s.max, start, sweep)
  const zones = zonesOf(s)
  const ranges = rangesFor(s, 'bar')
  // A marker is too short to be split.
  const style = ranges ? ({ place: 'bands', whole: 'whole', fade: 'fade', off: s.warnBar } as const)[s.bands!.bar] : s.warnBar
  return {
    statics: [
      { type: 'arc', center, r0, r1, from: start, to: start + sweep, color: 'marks', alpha: 0.16, look: it.look === 'marker' ? undefined : look },
      ...zones.map((z): StaticPart => ({ type: 'arc', center, r0: Math.max(0, r0 - 9), r1: Math.max(1, r0 - 4), from: at(z.from), to: at(z.to), color: 'warn' })),
      ...strip(s, at, center, Math.max(0, r0 - 9), Math.max(1, r0 - 4)),
      ...(it.marks ? ticks(s.min, s.max, s.step) : []).map((v): StaticPart => ({ type: 'tick', center, r0: Math.max(0, r0 - 18), r1: Math.max(1, r0 - 5),
        angle: at(v), width: 3, color: zones.some((z) => v >= z.from && v <= z.to) ? 'warn' : 'marks' })),
    ],
    live: [{ type: 'arc', reading: it.reading, own: it.own, ranges, center, min: s.min, max: s.max, start, sweep, rInner: r0, rOuter: r1, look,
      warn: look?.marker && (style === 'past' || style === 'bands') ? 'whole' : style, limit: s.warnHigh, low: s.warnLow }],
  }
}

/** The wording a part shows. */
export function wordsText(it: ItemOf<'words'>, readings: Reading[], items: Item[]): string {
  if (it.show === 'own') return it.text.trim()
  const s = readings[it.reading]
  const unit = getUnit(sourceOf(s), s.unit)
  if (it.show === 'name') return s.label.trim()
  if (it.show === 'min' || it.show === 'max') return String(s[it.show])
  if (it.show === 'both') return [s.label.trim(), unit.divideLabels ? '' : unit.label].filter(Boolean).join(' ')
  // "x1000" describes dial labels, not the full number.
  const labeled = items.some((d) => d.type === 'dial' && d.reading === it.reading && d.labelEvery)
  return unit.divideLabels && !labeled ? 'RPM' : unit.label
}

function itemParts(it: Item, readings: Reading[], items: Item[], face: NeedleLook): Parts {
  const { reading, x, y, own } = it
  const s = readings[reading]
  if (it.type === 'dial') return dialParts(it, s, face)
  if (it.type === 'bar') return barParts(it, s)
  if (it.type === 'line') {
    const [[x0, y0], [x1, y1]] = [180, 0].map((turn) => polar(it.angle + turn, it.length / 2, [x, y]))
    return { statics: [{ type: 'line', x0, y0, x1, y1, width: it.width, color: 'marks', alpha: own ? 1 : 0.35, own }], live: [] }
  }
  if (it.type === 'number') return { statics: [], live: [
    { type: 'number', reading, own, ranges: s.fixedNumber ? undefined : rangesFor(s, 'number'), fixed: s.fixedNumber, min: s.min, max: s.max, x, y, font: it.font, size: it.size, decimals: s.decimals, maxChars: widest({ ...s, font: it.font }).length }] }
  const font = wordsFont(it.font)
  if (it.type === 'words') {
    const text = wordsText(it, readings, items)
    const edge = it.show === 'min' ? s.min : it.show === 'max' ? s.max : null
    const warn = edge !== null && zonesOf(s).some((z) => edge >= z.from && edge <= z.to)
    return { statics: text ? [{ type: 'text', id: `${it.show === 'both' ? 'name' : it.show} ${it.show === 'own' ? it.id : reading}`, text, x, y,
      size: it.size, color: warn ? 'warn' : 'marks', font, own: warn ? null : own }] : [], live: [] }
  }
  const live: LivePart[] = []
  if (s.warnHigh !== null) live.push({ type: 'alert', reading, x, y, size: it.size, font, text: 'HIGH', above: s.warnHigh })
  if (s.warnLow !== null) live.push({ type: 'alert', reading, x, y, size: it.size, font, text: 'LOW', below: s.warnLow })
  if (it.lost) live.push({ type: 'nodata', reading, x, y, size: it.lostSize, text: it.lost, font })
  return { statics: [], live }
}

/** One color all over. */
const FLAT: Art = { w: SIZE, h: SIZE, frames: 1, scale: 1, solid: true, colors: [['#000000', '#000000']], draw: () => {} }
const pictures = new Map<string, Art>()
/** An animated face, from the parts its animation describes. */
function animatedLayout({ animated, colors }: Scene): Layout {
  if (!animated) return { statics: [], live: [] }
  const made = getAnimation(animated.id)!
  const s = animated.reading
  const unit = getUnit(sourceOf(s), s.unit)
  const gap = stageGap(animated)
  const parts: AnimatedPart[] = made.build({
    stage: (first, last) => stageShow(animated.starts, gap, first, last),
    gap, unit: unit.id,
    picture: (key, make) => {
      const id = `${made.id} ${unit.id} ${key}`
      return pictures.get(id) ?? pictures.set(id, make()).get(id)!
    },
    start: (i) => (i ? animated.starts[i - 1] : s.min),
    value: (base) => base * unit.scale + unit.offset,
    // Moving a stage can leave a part no room, and the gauge refuses a range that ends before it begins.
  }).filter(({ show }) => !show || (show.from ?? -Infinity) < (show.to ?? Infinity))
  const font = s.font
  const pair = (c: Shade) => { const [day, night] = resolve(made, animated.tints, c); return { day, night } }
  const colorOf = (c: NumberShade): OwnColor => (c === 'number' ? { day: colors.day.number, night: colors.night.number } : pair(c))
  const [day, night] = made.tints.outline ? tintOf(made, animated.tints, 'outline') : ['#000000', '#000000']
  // The same picture in two places must stay one picture in the file.
  const tinted = new Map<Art, Art>()
  const artOf = (art: Art) => tinted.get(art) ?? tinted.set(art, tintArt(made, animated.tints, art)).get(art)!
  const looksOf = (p: { art: Art; looks?: Look[] }): Picture => ({ art: artOf(p.art), looks: wear(made, animated.tints, p.art, p.looks) })
  const live = parts.flatMap((p): LivePart[] => {
    const base = { reading: 0, show: p.show, flash: p.flash, ...('outline' in p ? { outline: p.outline, edge: { day, night } } : {}) }
    switch (p.type) {
      case 'backdrop': case 'base': return []
      case 'pointer': return [{ ...base, type: 'pointer', ...looksOf(p), center: [p.x, p.y], pivot: p.pivot, min: p.min, max: p.max, start: p.start, sweep: p.sweep,
        ...(p.reveal ? { reveal: { ...looksOf(p.reveal), x: p.reveal.x, y: p.reveal.y } } : {}) }]
      case 'sprite': return [{ ...base, type: 'sprite', ...looksOf(p), x: p.x, y: p.y, fps: p.fps, through: p.through, travel: p.travel }]
      case 'fill': return [{ ...base, type: 'fill', min: s.min, max: s.max, top: p.top, bottom: p.bottom, wave: p.wave, bubbles: p.bubbles, own: pair(p.color), warnColor: pair(p.warn) }]
      case 'particles': return [{ ...base, type: 'particles', motion: p.motion, count: p.count, x: p.x ?? C, y: p.y ?? C, reach: p.reach, own: pair(p.color) }]
      case 'number': return [{ ...base, type: 'number', fixed: !p.warns, min: s.min, max: s.max, x: p.x, y: p.y, size: p.size, decimals: s.decimals, maxChars: widest(s).length, font }]
      case 'warning': {
        const limit = p.at === 'high' ? s.warnHigh : s.warnLow
        return limit === null ? [] : [{ ...base, type: 'alert', x: p.x, y: p.y, size: p.size, text: p.text, font: wordsFont(font), own: pair(p.color), ...(p.at === 'high' ? { above: limit } : { below: limit }) }]
      }
      case 'label': case 'nodata': return [{ ...base, type: p.type, x: p.x, y: p.y, size: p.size, text: p.text, font: wordsFont(font), own: colorOf(p.color) }]
    }
  })
  const behind = parts.find((p) => p.type === 'base')
  return { statics: [], live, backdrops: parts.flatMap((p) => (p.type === 'backdrop' ? [{ ...looksOf(p), show: p.show }] : [])),
    plainBase: !behind, base: behind ? looksOf(behind) : { art: { ...FLAT, colors: [[colors.day.face, colors.night.face]], base: FLAT }, looks: [] } }
}

/** Small text gets a thinner edge, or it would fill up. The drawing leaves the last pixel free. */
const edgeWidth = (size: number, width: number) => 1 + Math.max(1, Math.round((size * width) / 100))

/** Puts the user's outline around the numbers, and around the words if they want that. */
function outlined({ statics, live }: Layout, { width, on, day, night }: Outline): Layout {
  const edge = { day, night }
  return {
    statics: statics.map((p) => p.type === 'text' && (on === 'all' || /^(label|min|max) /.test(p.id)) ? { ...p, outline: edgeWidth(p.size, width), edge } : p),
    live: live.map((p) => p.type === 'number' || (on === 'all' && (p.type === 'alert' || p.type === 'nodata')) ? { ...p, outline: edgeWidth(p.size, width), edge } : p),
  }
}

export function buildLayout(scene: Scene): Layout {
  if (scene.kind === 'animated') return animatedLayout(scene)
  const readings = activeReadings(scene)
  const items = sceneItems(scene)
  const parts = items.map((it) => itemParts(it, readings, items, scene))
  const layout: Layout = { statics: parts.flatMap((p) => p.statics), live: parts.flatMap((p) => p.live) }
  if (scene.clips.length) layout.clips = scene.clips.map((c) => {
    const reading = readings[c.reading] ? c.reading : 0, r = readings[reading], art = clipArt(c)
    return { type: 'sprite', reading, art, looks: [], x: Math.round(c.x - (c.w * c.scale) / 2), y: Math.round(c.y - (c.h * c.scale) / 2), fps: c.fps, through: followOf(c, r), show: showOf(c, r) }
  })
  return scene.outline ? { ...outlined(layout, scene.outline), clips: layout.clips } : layout
}

/** The parts a scene is made of. */
export const sceneItems = (scene: Scene): Item[] => {
  if (scene.kind === 'custom') return scene.custom?.items ?? []
  if (scene.kind === 'animated') return []
  return (scene.kind === 'quad' ? quadItems(scene) : singleItems(scene)).map((it, i) => ({ ...it, id: i + 1 }) as Item)
}

/** Which quarter of the screen a point is in, in the order of `Scene.quad`. */
export const quarterAt = (x: number, y: number): number => (y < C ? 0 : 2) + (x < C ? 0 : 1)

/** Half the distance between the centers of two small dials. */
const DIAL_OFFSET = 98

const base = { id: 0, own: null }
type Text = 'name' | 'unit' | 'both' | 'min' | 'max'

/** A small dial for one quarter. A combo swaps the dial labels for a number. */
function smallDial(s: Reading, reading: number, style: Style): Item[] {
  const unit = getUnit(sourceOf(s), s.unit)
  const x = C + (reading % 2 ? 1 : -1) * DIAL_OFFSET
  const y = C + (reading < 2 ? -1 : 1) * DIAL_OFFSET
  const font = wordsFont(s.font)
  const { capital, digit, minus } = getFont(font)
  const part = { ...base, reading, x, y, font: s.font }
  const words = (show: Text, dy: number, size: number): Item => ({ ...part, type: 'words', show, text: '', y: y + dy, size })
  // Only every second or third step is labeled, so the labels can stay large.
  const every = Math.ceil((ticks(s.min, s.max, s.step).length - 1) / 4)
  const dial: Item = { ...part, type: 'dial', r: 94, start: START, sweep: SWEEP, ...needleOf(s, 78), marks: true, zones: true, minor: 2,
    labelEvery: style === 'combo' ? 0 : Math.max(1, every), labelSize: Math.min(24, Math.round(13.6 / digit)) }
  if (style === 'combo') {
    const name = [s.label.trim(), unit.divideLabels ? '' : unit.label].filter(Boolean).join(' ')
    return [dial, words('both', -45, fitText(name, font, 24, 118)),
      { ...part, type: 'number', y: y + 64, size: fitNumber(s, 100, 60) },
      { ...part, type: 'alert', y: y + 27, size: Math.min(26, Math.round(13.5 / capital)), lost: '', lostSize: 20 }]
  }
  // HIGH fits between the dial labels beside it.
  const word = Math.min(24, Math.round(12.5 / capital))
  const room = Math.min(...dialParts(dial as ItemOf<'dial'>, s, MEASURE).statics.map((p) => p.type === 'text' && Math.abs(p.y - (y - 20)) < (word + p.size) * 0.4
    ? Math.abs(p.x - x) - textWidth(p.text, p.size, font) / 2 : 100))
  return [dial, words('name', 78, fitText(s.label.trim(), font, 24, 84)), words('unit', 56, fitText(unit.label, font, 18, 46)),
    { ...part, type: 'alert', y: y - 20, size: Math.max(12, Math.min(word, Math.floor((room * 2) / (4 * getFont(font).digit)))), lost: '--', lostSize: Math.min(32, Math.round(15 / minus)) }]
}

/**
 * Four readings, each in its own style. A digital quarter has a large number
 * near the center, and a bar on the rim that rises with the value.
 */
function quadItems({ quad, quadStyles }: Scene): Item[] {
  // Small dials already separate themselves.
  const items: Item[] = !quadStyles.includes('digital') ? [] : [0, 90].map((angle) =>
    ({ ...base, type: 'line', reading: 0, x: C, y: C, length: 380, angle, width: 2 }))
  // From the lower end of each quarter of the rim to its upper end.
  const bars = [[184, 82], [356, -82], [94, 82], [86, -82]]
  quad.forEach((s, reading) => {
    if (quadStyles[reading] !== 'digital') return items.push(...smallDial(s, reading, quadStyles[reading]))
    const font = wordsFont(s.font)
    const unit = getUnit(sourceOf(s), s.unit)
    const [start, sweep] = bars[reading]
    const sx = reading % 2 ? 1 : -1
    const sy = reading < 2 ? -1 : 1
    const part = { ...base, reading, font: s.font }
    if (s.bar !== 'none') items.push({ ...base, type: 'bar', reading, x: C, y: C, r: 234, thick: 20, start, sweep, look: s.bar, marks: false })
    const name = [s.label.trim(), unit.divideLabels ? '' : unit.label].filter(Boolean).join(' ')
    items.push({ ...part, type: 'words', show: 'both', text: '', x: C + sx * 82, y: C + sy * 119, size: fitText(name, font, 28, 144) },
      { ...part, type: 'number', x: C + sx * 92, y: C + sy * 62, size: fitNumber(s, 164, 96) },
      { ...part, type: 'alert', x: C + sx * 48, y: C + sy * 160, size: Math.min(36, Math.round(18.7 / getFont(font).capital)), lost: '', lostSize: 28 })
  })
  return items
}

function singleItems({ single: s, style }: Scene): Item[] {
  const font = wordsFont(s.font)
  const { digit, capital } = getFont(font)
  const unit = getUnit(sourceOf(s), s.unit)
  const part = { ...base, reading: 0, x: C, y: C, font: s.font }
  const words = (show: Text, x: number, y: number, size: number): Item => ({ ...part, type: 'words', show, text: '', x, y, size })
  const nameSize = (max: number, width: number) => fitText(s.label, font, max, width)
  const alert = (y: number, max: number, height: number, lost = ''): Item =>
    ({ ...part, type: 'alert', y, size: Math.min(max, Math.round(height / capital)), lost, lostSize: Math.min(34, Math.round(24.5 / capital)) })

  if (style === 'digital') {
    const items: Item[] = []
    if (s.bar !== 'none') {
      items.push({ ...base, type: 'bar', reading: 0, x: C, y: C, r: 230, thick: 30, start: START, sweep: SWEEP, look: s.bar, marks: true })
      const endSize = Math.min(26, Math.round(17.7 / digit))
      // End labels sit just inside the ends of the bar.
      for (const [id, side] of [['min', -1], ['max', 1]] as const)
        items.push(words(id, C + side * (118 - textWidth(String(s[id]), endSize, font) / 2), 386, endSize))
    }
    items.push(words('name', C, 126, nameSize(40, 190)))
    if (!unit.divideLabels) items.push(words('unit', C, 340, 34))
    items.push({ ...part, type: 'number', y: 236, size: s.bar === 'none' ? fitNumber(s, 400, 190) : fitNumber(s, 310, 170) }, alert(422, 44, 31.7))
    return items
  }

  // Labels shrink when there are many, or when they are long.
  const majors = ticks(s.min, s.max, s.step)
  const longest = Math.max(...majors.map((v) => String(Number((v / (unit.divideLabels ?? 1)).toFixed(3))).length))
  const labelSize = Math.max(20, Math.min(42, Math.round(720 / (majors.length * longest * digit * 1.08 + 6))))
  const dial: ItemOf<'dial'> = { ...part, type: 'dial', r: 235, start: START, sweep: SWEEP, ...needleOf(s, style === 'combo' ? 188 : 200), marks: true, zones: true,
    minor: s.minor, labelEvery: 1, labelSize }
  if (style === 'analog')
    return [dial, words('name', C, 334, nameSize(42, 138)), words('unit', C, 378, 30), alert(428, 44, 31.7, 'NO DATA')]

  // The number uses the gap between the dial labels beside it.
  const y = 334
  const gap = Math.min(...dialParts(dial, s, MEASURE).statics.map((p) => p.type === 'text' && Math.abs(p.y - y) < 42 + p.size / 2
    ? Math.abs(p.x - C) - textWidth(p.text, p.size, font) / 2 : 100))
  return [dial, words('name', C, 152, nameSize(34, 130)), { ...part, type: 'number', y, size: fitNumber(s, 2 * (gap - 7), 92) },
    unit.divideLabels ? words('unit', C, 184, 24) : words('unit', C, 392, 28), alert(434, 38, 27.4)]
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
