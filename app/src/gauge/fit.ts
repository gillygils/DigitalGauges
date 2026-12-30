// Sizes for the parts of a ready-made face, so that any reading fits in any place.
import { getFont, textWidth, wordsFont, type FontId } from './fonts.ts'
import { ticks, widest } from './layout.ts'
import { defaultReading, type Reading } from './scene.ts'
import { getUnit, sourceOf, type Shows } from './sources.ts'

/** A reading for a face, with the look the face gives it. */
export const reading = ({ source, custom }: Shows, look: Partial<Reading> = {}): Reading => ({ ...defaultReading(source, custom), ...look })
/** Largest size at which the longest value fits. */
export const fitNumber = (r: Reading, font: FontId, max: number, width: number): number =>
  Math.max(16, Math.min(max, Math.floor((width / textWidth(widest({ ...r, font }), 100, font)) * 100 - 1)))
/** Largest size at which some words fit. */
export const fitWords = (text: string, font: FontId, max: number, width: number): number =>
  Math.max(12, Math.min(max, Math.floor(width / (Math.max(1, text.length) * getFont(wordsFont(font)).capital))))
export const unitOf = (r: Reading) => getUnit(sourceOf(r), r.unit)
/** The name with its unit, without "x1000", which only suits dial labels. */
export const both = (r: Reading) => (unitOf(r).divideLabels ? r.label : `${r.label} ${unitOf(r).label}`.trim())
/** Labels every step, or every second one when more than `most` would be too many. */
export const every = (r: Reading, most: number) => Math.ceil(ticks(r.min, r.max, r.step).length / most)
/** Size of the numbers around a dial. More than `chars` of them in one label need smaller ones. */
export function labelSize(r: Reading, size: number, chars: number): number {
  const longest = Math.max(...ticks(r.min, r.max, r.step).map((v) => String(Number((v / (unitOf(r).divideLabels ?? 1)).toFixed(3))).length))
  return Math.max(16, Math.min(size, Math.floor((size * chars) / longest)))
}
/** Everyone knows MPH is speed. PSI could be anything, so it needs its name. */
export const tag = (r: Reading): { show: 'unit' | 'both'; text: string } => (r.source === 'speed' ? { show: 'unit', text: unitOf(r).label } : { show: 'both', text: both(r) })
