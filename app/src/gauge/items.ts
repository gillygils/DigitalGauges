// The parts of a scene that can be placed freely. The ready-made scenes are
// made of the same parts, so unlocking one never changes how it looks.
import type { FontId } from './fonts.ts'
import { FONTS } from './fonts.ts'
import { isNeedle, type NeedleId } from './needles.ts'
import type { BarStyle, Theme } from './scene.ts'

/** What words show. All but `own` follow the reading. */
export type Words = 'own' | 'name' | 'unit' | 'both' | 'min' | 'max'
export type OwnColor = Record<Theme, string> | null

interface Base {
  id: number
  /** The center of the part, in screen pixels. */
  x: number
  y: number
  /** Place of the part's reading in the scene. Lines and own words ignore it. */
  reading: number
  /** Replaces the scene color of the needle, bar, number, words or line. */
  own: OwnColor
}

export type Item = Base & (
  /** Angles are clockwise from the right. `needle` is its length, and 0 leaves it out. */
  | { type: 'dial'; r: number; start: number; sweep: number; needle: number; marks: boolean; zones: boolean
      /** Without one, the needle is plain. */
      shape?: NeedleId
      minor: number; labelEvery: number; labelSize: number; font: FontId }
  /** `r` is the outer edge. A negative sweep fills counterclockwise. */
  | { type: 'bar'; r: number; thick: number; start: number; sweep: number; look: Exclude<BarStyle, 'none'>; marks: boolean }
  | { type: 'number'; size: number; font: FontId }
  | { type: 'words'; show: Words; text: string; size: number; font: FontId }
  /** HIGH or LOW. `lost` appears when the sensor is not answering. */
  | { type: 'alert'; size: number; font: FontId; lost: string; lostSize: number }
  | { type: 'line'; length: number; angle: number; width: number }
)
export type ItemType = Item['type']
export type ItemOf<T extends ItemType> = Extract<Item, { type: T }>

export const MAX_ITEMS = 40
export const MAX_READINGS = 4

/** Smallest and largest allowed value of each setting. */
export const LIMITS = {
  x: [0, 480], y: [0, 480], r: [40, 240], start: [0, 360], needle: [0, 240], minor: [1, 10], labelEvery: [0, 20],
  labelSize: [8, 80], thick: [4, 80], size: [10, 300], lostSize: [6, 300], length: [10, 480], angle: [0, 180], width: [1, 20],
} as const
export const MIN_SWEEP = 20
export const MAX_SWEEP = 350

const FIELDS: Record<ItemType, (keyof typeof LIMITS)[]> = {
  dial: ['r', 'start', 'needle', 'minor', 'labelEvery', 'labelSize'], bar: ['r', 'thick', 'start'],
  number: ['size'], words: ['size'], alert: ['size', 'lostSize'], line: ['length', 'angle', 'width'],
}

/** Whether a saved part is usable. */
export function itemOk(item: Item, readings: number): boolean {
  const it = item as unknown as Record<string, unknown>
  if (!it || !Object.hasOwn(FIELDS, it.type as string)) return false
  const type = it.type as ItemType
  const within = (key: keyof typeof LIMITS) => {
    const v = it[key]
    return typeof v === 'number' && v >= LIMITS[key][0] && v <= LIMITS[key][1]
  }
  const flag = (...keys: string[]) => keys.every((k) => typeof it[k] === 'boolean')
  const words = (...keys: string[]) => keys.every((k) => typeof it[k] === 'string' && (it[k] as string).length <= 24)
  const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
  const own = it.own as OwnColor
  return Number.isInteger(it.id) && ['x', 'y', ...FIELDS[type]].every((k) => within(k as keyof typeof LIMITS)) &&
    Number.isInteger(it.reading) && (it.reading as number) >= 0 && (it.reading as number) < readings &&
    (own === null || (hex(own?.day) && hex(own?.night))) &&
    (type === 'line' || type === 'bar' || FONTS.some((f) => f.id === it.font)) &&
    ((type !== 'dial' && type !== 'bar') || (typeof it.sweep === 'number' && Math.abs(it.sweep) >= MIN_SWEEP && Math.abs(it.sweep) <= MAX_SWEEP)) &&
    (type !== 'dial' || (isNeedle(it.shape) && flag('marks', 'zones') && Number.isInteger(it.minor) && Number.isInteger(it.labelEvery))) &&
    (type !== 'bar' || (flag('marks') && ['solid', 'segments', 'fine', 'thin', 'marker'].includes(it.look as string))) &&
    (type !== 'words' || (words('text') && ['own', 'name', 'unit', 'both', 'min', 'max'].includes(it.show as string))) &&
    (type !== 'alert' || words('lost'))
}
