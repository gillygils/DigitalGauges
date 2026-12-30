// Readings the user makes up: a name, a unit and a range. Where one comes from
// is part of a gauge's sensor setup. The id is all the gauge knows about it.
import type { CustomId } from './sources.ts'

export interface CustomReading {
  /** `x_` and up to 13 small letters and digits. It stands for one meaning in one unit, so another unit needs another id. */
  id: CustomId
  name: string
  unit: string
  /** The range and limits a new face starts with. */
  min: number
  max: number
  decimals: number
  warnHigh: number | null
  warnLow: number | null
}

export const MAX_CUSTOM_NAME = 24
export const MAX_UNIT = 8
/** How many one gauge can take (firmware/gauge/face.h). */
export const MAX_CUSTOM = 8
const BIGGEST = 99999

/** Random, so that readings made on two phones are never taken for each other. */
export const newCustomId = (): CustomId => `x_${Array.from({ length: 8 }, () => Math.floor(Math.random() * 36).toString(36)).join('')}`

export const customName = (name: unknown, max = MAX_CUSTOM_NAME): string =>
  typeof name === 'string' ? [...name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : ''

/** Why these settings cannot make a reading, or null. */
export function customError(c: Omit<CustomReading, 'id'>): string | null {
  if (!customName(c.name)) return 'Give it a name.'
  const all = [c.min, c.max, ...[c.warnHigh, c.warnLow].filter((v) => v !== null)]
  if (!all.every(Number.isFinite)) return 'Enter a number.'
  if (Math.abs(c.min) > BIGGEST || Math.abs(c.max) > BIGGEST) return `The range can go from -${BIGGEST} to ${BIGGEST}.`
  if (c.max <= c.min) return 'The highest value must be above the lowest.'
  if (c.max - c.min < 0.01) return 'The highest and lowest values are too close together.'
  for (const v of [c.warnHigh, c.warnLow]) if (v !== null && (v < c.min || v > c.max)) return `Choose warnings between ${c.min} and ${c.max}, so they show on the gauge.`
  if (c.warnHigh !== null && c.warnLow !== null && c.warnLow >= c.warnHigh) return 'The low warning must be below the high one.'
  return null
}

/** Reads one from a file. Null if it is not usable. Always has its parts in the same order. */
export function readCustom(raw: unknown, id: unknown = (raw as CustomReading | null)?.id): CustomReading | null {
  const c = raw as CustomReading | null
  if (!c || typeof c !== 'object' || typeof id !== 'string' || !/^x_[a-z0-9]{1,13}$/.test(id) || ![0, 1, 2].includes(c.decimals)) return null
  const limit = (v: unknown) => (typeof v === 'number' ? v : null)
  const out: CustomReading = { id: id as CustomId, name: customName(c.name), unit: customName(c.unit, MAX_UNIT), min: c.min, max: c.max, decimals: c.decimals,
    warnHigh: limit(c.warnHigh), warnLow: limit(c.warnLow) }
  return typeof c.min === 'number' && typeof c.max === 'number' && !customError(out) ? out : null
}

/** Adds the ones that are not in the list yet. Returns the same list if there are none. */
export function mergeCustom(list: CustomReading[], found: CustomReading[]): CustomReading[] {
  const fresh = found.filter((c, i) => !list.some((o) => o.id === c.id) && found.findIndex((o) => o.id === c.id) === i)
  return fresh.length ? [...list, ...fresh] : list
}

/** Quick starts. Their ranges are only examples. */
export const IDEAS: Omit<CustomReading, 'id'>[] = [
  { name: 'Transmission temp', unit: '°F', min: 100, max: 300, decimals: 0, warnHigh: null, warnLow: null },
  { name: 'Exhaust temp', unit: '°F', min: 0, max: 2000, decimals: 0, warnHigh: null, warnLow: null },
  { name: 'Brake pressure', unit: 'PSI', min: 0, max: 1500, decimals: 0, warnHigh: null, warnLow: null },
  { name: 'Ethanol', unit: '%', min: 0, max: 100, decimals: 0, warnHigh: null, warnLow: null },
]
