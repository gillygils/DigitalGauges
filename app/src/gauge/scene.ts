// The editable settings of a scene: one gauge, four readings at once, or parts placed freely.
import { FONTS, type FontId } from './fonts.ts'
import { startsError, type AnimatedFace } from './animation.ts'
import { getAnimation } from './gallery-animated.ts'
import { MAX_CLIPS, clipOk, type Clip } from './clips.ts'
import { pictureOk, type NeedlePicture } from './ownneedle.ts'
import { isNeedle, type NeedleId } from './needles.ts'
import { bandsOk, type Bands } from './bands.ts'
import { MAX_ITEMS, MAX_READINGS, itemOk, type Item } from './items.ts'
import { readCustom, type CustomReading } from './custom.ts'
import { convert, getSource, getUnit, isCustom, roundTo, sourceOf, type SourceId, type UsualId } from './sources.ts'

export type SceneKind = 'single' | 'quad' | 'custom' | 'animated'
export type Style = 'analog' | 'digital' | 'combo'
export type Theme = 'day' | 'night'
/** How a digital gauge shows its bar. */
export type BarStyle = 'solid' | 'segments' | 'fine' | 'thin' | 'marker' | 'none'

/** How a bar shows a warning: only the part past the limit, all of it, or all of it with a quick fade. */
export type WarnStyle = 'past' | 'whole' | 'fade'

export interface Palette {
  face: string
  marks: string
  live: string
  number: string
  warn: string
}

export interface Reading {
  source: SourceId
  /** Set when the user made this reading up. */
  custom?: CustomReading
  unit: string
  label: string
  min: number
  max: number
  step: number
  minor: number
  decimals: number
  warnHigh: number | null
  warnLow: number | null
  font: FontId
  /** Used when this gauge is digital. */
  bar: BarStyle
  /** Shape of the needle when it has one. Plain if missing. */
  needle?: NeedleId
  warnBar: WarnStyle
  /** Color ranges, or null for none. */
  bands: Bands | null
  /** The number keeps its color, whatever the reading does. */
  fixedNumber: boolean
}

/** An edge around the numbers of a face, or around its words as well. */
export interface Outline {
  on: 'numbers' | 'all'
  /** In hundredths of the text size, so small text gets a thinner one. */
  width: number
  day: string
  night: string
}
export const OUTLINE_WIDTH = [2, 12] as const
/** Starts in the color of the needle or bar, because black would not show on a black face. */
export const newOutline = ({ day, night }: Record<Theme, Palette>): Outline => ({ on: 'numbers', width: 5, day: day.live, night: night.live })

/** A design whose parts are placed freely. */
export interface Custom {
  readings: Reading[]
  items: Item[]
}

export interface Scene {
  version: 2
  kind: SceneKind
  /** The single gauge's style. */
  style: Style
  single: Reading
  /** Top left, top right, bottom left, bottom right. */
  quad: Reading[]
  /** One style per quarter, in the same order. */
  quadStyles: Style[]
  /** Empty until the user first builds their own. */
  custom: Custom | null
  /** A ready-made animation and its settings, for that kind of face only. */
  animated: AnimatedFace | null
  /** For every kind but animated faces, which have their own. */
  outline: Outline | null
  /** The user's own needle, for needles of the shape `own`. */
  needlePicture: NeedlePicture | null
  /** The user's own animations, behind the numbers and dials. Not for animated faces. */
  clips: Clip[]
  colors: Record<Theme, Palette>
  /** 480x480 picture as a data URL. */
  image: string | null
  imageDim: number
}

/** The readings on screen now. The other kinds keep their own for later. */
export const activeReadings = (s: Scene): Reading[] =>
  s.kind === 'animated' && s.animated ? [s.animated.reading] : s.kind === 'custom' && s.custom ? s.custom.readings : s.kind === 'quad' ? s.quad : [s.single]

export const editReading = (s: Scene, index: number, make: (r: Reading) => Reading): Scene =>
  s.kind === 'animated' && s.animated
    ? { ...s, animated: { ...s.animated, reading: make(s.animated.reading) } }
    : s.kind === 'custom' && s.custom
    ? { ...s, custom: { ...s.custom, readings: s.custom.readings.map((r, i) => (i === index ? make(r) : r)) } }
    : s.kind === 'quad'
    ? { ...s, quad: s.quad.map((r, i) => (i === index ? make(r) : r)) }
    : { ...s, single: make(s.single) }

export const BARS: { id: BarStyle; name: string }[] = [
  { id: 'solid', name: 'Solid' }, { id: 'segments', name: 'Segments' }, { id: 'fine', name: 'Fine lines' },
  { id: 'thin', name: 'Thin' }, { id: 'marker', name: 'Marker' }, { id: 'none', name: 'No bar' },
]

export const WARN_STYLES: { id: WarnStyle; name: string }[] = [
  { id: 'past', name: 'Only past the limit' }, { id: 'whole', name: 'Whole bar' }, { id: 'fade', name: 'Whole bar, fading' },
]

const redNight: Palette = { face: '#000000', marks: '#C04A20', live: '#FF5A1E', number: '#E05020', warn: '#FFD0C0' }

export const PRESETS: { id: string; name: string; colors: Record<Theme, Palette> }[] = [
  { id: 'black', name: 'Black', colors: {
    day: { face: '#000000', marks: '#F2F2F2', live: '#FF6E00', number: '#FFFFFF', warn: '#FF3B30' },
    night: redNight } },
  { id: 'white', name: 'White face', colors: {
    day: { face: '#F4F4F0', marks: '#161616', live: '#D01818', number: '#101010', warn: '#C00000' },
    night: { face: '#000000', marks: '#A8B4B8', live: '#FF4030', number: '#C8D4D8', warn: '#FF4030' } } },
  { id: 'cream', name: 'Cream', colors: {
    day: { face: '#EDE0BC', marks: '#2A2118', live: '#8E1B12', number: '#2A2118', warn: '#A80000' },
    night: { face: '#100C04', marks: '#C89848', live: '#F0A030', number: '#D8A858', warn: '#FF5038' } } },
  { id: 'green', name: 'Green glow', colors: {
    day: { face: '#04100C', marks: '#B8F0D0', live: '#30F090', number: '#D8FFE8', warn: '#FF5040' },
    night: { face: '#000000', marks: '#289058', live: '#30C070', number: '#38B870', warn: '#FF5040' } } },
  { id: 'blue', name: 'Blue', colors: {
    day: { face: '#06183C', marks: '#E8F0FF', live: '#FFD028', number: '#FFFFFF', warn: '#FF6050' },
    night: { face: '#000410', marks: '#6888C0', live: '#C8A020', number: '#90A8D8', warn: '#FF5040' } } },
]

export function defaultReading(id: UsualId): Reading
/** One the user made up needs its settings. */
export function defaultReading(id: SourceId, custom: CustomReading | undefined): Reading
export function defaultReading(id: SourceId, custom?: CustomReading): Reading {
  const s = sourceOf({ source: id, custom })
  const u = s.units[0]
  return { source: id, ...(custom ? { custom } : {}), unit: u.id, label: s.label, min: u.min, max: u.max, step: u.step, minor: 5,
    decimals: u.decimals, warnHigh: s.warnHigh, warnLow: s.warnLow,
    font: 'Barlow Condensed', bar: 'solid', warnBar: 'past', bands: null, fixedNumber: false }
}

export function defaultScene(): Scene {
  return {
    version: 2, kind: 'single', style: 'combo', single: defaultReading('boost'),
    quad: (['speed', 'rpm', 'boost', 'oil_pressure'] as const).map((id) => defaultReading(id)),
    quadStyles: ['digital', 'digital', 'digital', 'digital'], custom: null, animated: null, outline: null, needlePicture: null, clips: [],
    colors: structuredClone(PRESETS[0].colors), image: null, imageDim: 40,
  }
}

/** A new unit gets a sensible range, and the limits are converted. */
export function withUnit(r: Reading, id: string): Reading {
  const s = sourceOf(r)
  const from = getUnit(s, r.unit)
  const to = getUnit(s, id)
  if (from.id === to.id) return r
  const edge = (v: number) => Number((((v - from.offset) / from.scale) * to.scale + to.offset).toFixed(3))
  const bands = r.bands && { ...r.bands, list: r.bands.list.map((x) => ({ ...x, from: edge(x.from), to: edge(x.to) })) }
  const limit = (v: number | null) => (v === null ? null : convert(v, from, to))
  return { ...r, bands, unit: to.id, min: to.min, max: to.max, step: to.step, decimals: to.decimals,
    warnHigh: limit(r.warnHigh), warnLow: limit(r.warnLow) }
}

/** Returns a message if the numbers cannot make a working gauge. */
export function rangeError(s: Reading): string | null {
  if (![s.min, s.max, s.step].every(Number.isFinite)) return 'Enter a number.'
  if (s.max <= s.min) return 'The highest value must be above the lowest.'
  if (s.step <= 0) return 'The label spacing must be above zero.'
  if (s.step > s.max - s.min) return 'The label spacing is larger than the whole range.'
  if ((s.max - s.min) / s.step > 20) return 'That makes more than 20 labels. Use a larger spacing.'
  return null
}

export function limitError(s: Reading): string | null {
  for (const v of [s.warnHigh, s.warnLow]) {
    if (v !== null && !Number.isFinite(v)) return 'Enter a number.'
    if (v !== null && (v < s.min || v > s.max)) return `Choose a limit between ${s.min} and ${s.max}, so it shows on the gauge.`
  }
  if (s.warnHigh !== null && s.warnLow !== null && s.warnLow >= s.warnHigh)
    return 'The low limit must be below the high limit.'
  return null
}

const isStyle = (v: unknown) => ['analog', 'digital', 'combo'].includes(v as string)
const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

function readingOk(r: Reading): boolean {
  // One the user made up is only usable with its name and unit.
  if (!r || typeof r.source !== 'string' || (isCustom(r.source) ? !readCustom(r.custom, r.source) : r.custom !== undefined)) return false
  const source = sourceOf(r)
  return !!source && source.units.some((u) => u.id === r.unit) && typeof r.label === 'string' &&
    [0, 1, 2].includes(r.decimals) && Number.isInteger(r.minor) && r.minor >= 1 && r.minor <= 10 &&
    FONTS.some((f) => f.id === r.font) && BARS.some((b) => b.id === r.bar) && isNeedle(r.needle) && WARN_STYLES.some((w) => w.id === r.warnBar) && bandsOk(r.bands) && typeof r.fixedNumber === 'boolean' &&
    r.warnHigh !== undefined && r.warnLow !== undefined && !rangeError(r) && !limitError(r)
}

/** How far a stage's edge gives way, in the unit on screen. */
export const stageGap = (a: AnimatedFace): number =>
  Number((getAnimation(a.id)!.gap * Math.abs(getUnit(sourceOf(a.reading), a.reading.unit).scale)).toFixed(3))

/** The reading an animated face shows in its still picture. */
export function stillValue(s: Scene): number | null {
  if (s.kind !== 'animated' || !s.animated) return null
  const { reading, id } = s.animated
  const u = getUnit(sourceOf(reading), reading.unit)
  return getAnimation(id)!.still * u.scale + u.offset
}

/** The animation's own range, in the reading's unit. */
function inRange(id: string, r: Reading): Reading {
  const made = getAnimation(id)!
  const u = getUnit(sourceOf(r), r.unit)
  const [min, max] = made.range.map((v) => roundTo(v * u.scale + u.offset, 0))
  return { ...r, min, max }
}

/** A new face from an animation, in the reading's first unit. */
export function animatedScene(id: string): Scene {
  const made = getAnimation(id)!
  const reading = inRange(id, { ...defaultReading(made.source), font: made.font })
  const u = getUnit(getSource(made.source), reading.unit)
  return { ...defaultScene(), kind: 'animated', colors: structuredClone(made.colors),
    animated: { id, reading, tints: {}, starts: made.stages.slice(1).map((x) => roundTo(x.from! * u.scale + u.offset, 1)) } }
}

/** Changes the unit of an animated face, with its stages. */
export function animatedUnit(a: AnimatedFace, id: string): AnimatedFace {
  const s = sourceOf(a.reading)
  const [from, to] = [getUnit(s, a.reading.unit), getUnit(s, id)]
  return { ...a, reading: inRange(a.id, withUnit(a.reading, id)), starts: a.starts.map((v) => roundTo(((v - from.offset) / from.scale) * to.scale + to.offset, 1)) }
}

const animatedOk = (a: AnimatedFace): boolean => {
  const made = getAnimation(a?.id)
  return !!made && readingOk(a.reading) && a.reading.source === made.source && Array.isArray(a.starts) && a.starts.length === made.stages.length - 1 &&
    !startsError(a.starts, stageGap(a), a.reading) &&
    // A tint this version does not know is kept, and has no effect.
    !!a.tints && typeof a.tints === 'object' && Object.values(a.tints).every((t) => !!t && typeof t === 'object' && [t.day, t.night].every((c) => c === undefined || isHex(c)))
}

const customOk = (c: Custom): boolean =>
  Array.isArray(c?.readings) && c.readings.length >= 1 && c.readings.length <= MAX_READINGS && c.readings.every(readingOk) &&
  Array.isArray(c.items) && c.items.length <= MAX_ITEMS && c.items.every((it) => itemOk(it, c.readings.length)) &&
  new Set(c.items.map((it) => it.id)).size === c.items.length

/** Version 1 had one reading, stored directly in the scene. */
function upgrade(old: Record<string, unknown>): unknown {
  if (old?.version !== 1) return old
  const { source, unit, label, min, max, step, minor, decimals, warnHigh, warnLow, ...look } = old
  return { ...look, version: 2, kind: 'single', quad: defaultScene().quad,
    single: { source, unit, label, min, max, step, minor, decimals, warnHigh, warnLow } }
}

/** Reads a saved scene. Returns null unless every part is usable. */
export function parseScene(text: string | null): Scene | null {
  if (!text) return null
  try {
    const raw = upgrade(JSON.parse(text)) as Scene
    if (raw?.version !== 2) return null
    // Lettering used to be shared by the whole scene, and every bar was solid.
    const { font = 'Barlow Condensed', ...saved } = raw as Scene & { font?: FontId }
    // Faces from before there was a choice keep the look they had.
    const fill = (r: Reading): Reading => ({ ...r, font: r.font ?? font, bar: r.bar ?? 'solid', warnBar: r.warnBar ?? 'whole', bands: r.bands ?? null, fixedNumber: r.fixedNumber ?? false })
    const s: Scene = { ...defaultScene(), ...saved }
    s.single = fill(s.single)
    s.quad = s.quad.map(fill)
    if (s.animated) s.animated = { ...s.animated, tints: s.animated.tints ?? {}, reading: fill(s.animated.reading) }
    if (s.custom) s.custom = { ...s.custom, readings: s.custom.readings.map(fill) }
    const ok =
      ['single', 'quad', 'custom', 'animated'].includes(s.kind) && (s.animated === null ? s.kind !== 'animated' : animatedOk(s.animated)) && (s.custom === null ? s.kind !== 'custom' : customOk(s.custom)) &&
      isStyle(s.style) && Array.isArray(s.quadStyles) && s.quadStyles.length === 4 && s.quadStyles.every(isStyle) &&
      readingOk(s.single) && Array.isArray(s.quad) && s.quad.length === 4 && s.quad.every(readingOk) &&
      (['day', 'night'] as const).every((t) =>
        (['face', 'marks', 'live', 'number', 'warn'] as const).every((k) => isHex(s.colors?.[t]?.[k]))) &&
      (s.image === null || (typeof s.image === 'string' && s.image.startsWith('data:image/'))) &&
      (s.outline === null || (['numbers', 'all'].includes(s.outline?.on) && typeof s.outline.width === 'number' && s.outline.width >= OUTLINE_WIDTH[0] && s.outline.width <= OUTLINE_WIDTH[1] && isHex(s.outline.day) && isHex(s.outline.night))) &&
      Array.isArray(s.clips) && s.clips.length <= MAX_CLIPS && s.clips.every(clipOk) && new Set(s.clips.map((c) => c.id)).size === s.clips.length &&
      (s.needlePicture === null || pictureOk(s.needlePicture)) &&
      typeof s.imageDim === 'number' && s.imageDim >= 0 && s.imageDim <= 90
    return ok ? s : null
  } catch {
    return null
  }
}

const everyReading = (s: Scene): Reading[] => [s.single, ...s.quad, ...(s.custom?.readings ?? [])]
/** Every one a design has, also in the kinds of scene that are not open. */
export const customIn = (s: Scene): CustomReading[] => everyReading(s).flatMap((r) => r.custom ?? [])

/** Puts a changed reading into a design. Returns the same design if it does not use it. */
export function replaceCustom(scene: Scene, old: CustomReading, now: CustomReading): Scene {
  if (!everyReading(scene).some((r) => r.source === old.id)) return scene
  const oldLabel = sourceOf({ source: old.id, custom: old }).label
  const swap = (r: Reading): Reading => {
    if (r.source !== old.id) return r
    const fresh = defaultReading(now.id, now)
    const label = r.label === oldLabel ? fresh.label : r.label
    // Another unit makes the old range, limits and colors meaningless.
    return now.id === old.id ? { ...r, custom: now, label }
      : { ...fresh, label, font: r.font, bar: r.bar, warnBar: r.warnBar, fixedNumber: r.fixedNumber }
  }
  return { ...scene, single: swap(scene.single), quad: scene.quad.map(swap), custom: scene.custom && { ...scene.custom, readings: scene.custom.readings.map(swap) } }
}
