// Color ranges of a reading, such as rich, good and lean AFR.
import type { Reading, Theme } from './scene.ts'

/** How a bar shows them: each in its own place, or all of it in the current one's color. */
export type BandsBar = 'place' | 'whole' | 'fade' | 'off'

export interface Range { from: number; to: number; color: Record<Theme, string> }

export interface Bands {
  /** In the reading's unit. Where two overlap, the first wins. */
  list: Range[]
  bar: BandsBar
  needle: boolean
  number: boolean
  /** A colored strip along the dial or bar. */
  strip: boolean
}

/** The gauge takes 8 colored zones a part, and two are for the warnings. */
export const MAX_RANGES = 6

export const BANDS_BAR: { id: BandsBar; name: string }[] = [
  { id: 'place', name: 'Each in its place' }, { id: 'whole', name: 'Whole bar, one color' },
  { id: 'fade', name: 'Whole bar, fading' }, { id: 'off', name: 'No' },
]

const COLORS: Record<Theme, string>[] = [
  { day: '#3D9BFF', night: '#2A6CB8' }, { day: '#2FD070', night: '#1F9A52' }, { day: '#FF4A3D', night: '#D03A2C' },
  { day: '#FFC628', night: '#B88A18' }, { day: '#C070FF', night: '#8448B8' }, { day: '#30D0D8', night: '#1F9298' },
]

const tidy = (v: number) => Number(v.toFixed(3))

/** Three ranges to edit. They only show how it works, and are not tuning advice. */
export function exampleBands(r: Reading): Bands {
  const edges = r.unit === 'afr' ? [10, 13.5, 16, 20] : r.unit === 'lambda' ? [0.68, 0.92, 1.09, 1.36]
    : [0, 1, 2, 3].map((i) => tidy(Math.round((r.min + ((r.max - r.min) * i) / 3) * 10 ** r.decimals) / 10 ** r.decimals))
  return { list: [0, 1, 2].map((i) => ({ from: edges[i], to: edges[i + 1], color: { ...COLORS[i] } })), bar: 'place', needle: true, number: true, strip: true }
}

/** Adds a range after the last one, or in the first free space. */
export function addRange(r: Reading, b: Bands): Bands {
  const span = r.max - r.min
  const end = Math.max(r.min, ...b.list.map((x) => x.to))
  const from = end < r.max ? end : r.min
  const to = tidy(Math.min(r.max, from + span / 4))
  const free = COLORS.find((c) => !b.list.some((x) => x.color.day === c.day)) ?? COLORS[0]
  return { ...b, list: [...b.list, { from, to: to > from ? to : r.max, color: { ...free } }] }
}

/** A range that reaches an end of the scale goes on past it, so a reading off the scale keeps its color. */
export const reach = (x: Range, r: { min: number; max: number }): { from: number; to: number } =>
  ({ from: x.from <= r.min ? -1e9 : x.from, to: x.to >= r.max ? 1e9 : x.to })

/** Place in the list of the range a value is in, or null. */
export function rangeAt(list: Range[] | undefined, v: number | null, r: { min: number; max: number }): number | null {
  if (!list || v === null) return null
  const i = list.findIndex((x) => { const { from, to } = reach(x, r); return v >= from && v <= to })
  return i < 0 ? null : i
}

/** Overlaps and gaps, in words. */
export function rangeNotes(r: Reading): string[] {
  const list = [...(r.bands?.list ?? [])].sort((a, b) => a.from - b.from)
  const out: string[] = []
  list.slice(1).forEach((x, i) => {
    const last = Math.max(...list.slice(0, i + 1).map((o) => o.to))
    if (x.from < last) out.push(`Two ranges both cover ${tidy(x.from)} to ${tidy(Math.min(x.to, last))}. The higher one in the list is used there.`)
    else if (x.from > last) out.push(`${tidy(last)} to ${tidy(x.from)} has no range, so it uses the normal color.`)
  })
  return out
}

export function bandsOk(b: unknown): boolean {
  if (b === null) return true
  const x = b as Bands
  const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
  return !!x && Array.isArray(x.list) && x.list.length <= MAX_RANGES && BANDS_BAR.some((o) => o.id === x.bar) &&
    [x.needle, x.number, x.strip].every((v) => typeof v === 'boolean') &&
    x.list.every((r) => Number.isFinite(r?.from) && Number.isFinite(r?.to) && Math.abs(r.from) < 1e9 && Math.abs(r.to) < 1e9 && r.from < r.to && hex(r.color?.day) && hex(r.color?.night))
}
