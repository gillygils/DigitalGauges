// Lettering a gauge can use. All are openly licensed.

export type FontId = 'Barlow Condensed' | 'Oxanium' | 'B612' | 'Chakra Petch' | 'Orbitron' | 'Racing Sans One' | 'DSEG7'

export interface Font {
  id: FontId
  name: string
  weight: number
  /** Measured sizes, as a share of the text size. */
  digit: number
  dot: number
  minus: number
  height: number
  capital: number
  /** Used for words when the font only has digits. */
  words?: FontId
}

export const FONTS: Font[] = [
  { id: 'Barlow Condensed', name: 'Condensed', weight: 600, digit: 0.47, dot: 0.24, minus: 0.36, height: 0.7, capital: 0.48 },
  { id: 'Oxanium', name: 'Square', weight: 600, digit: 0.6, dot: 0.29, minus: 0.42, height: 0.69, capital: 0.66 },
  { id: 'B612', name: 'Cockpit', weight: 700, digit: 0.67, dot: 0.32, minus: 0.48, height: 0.76, capital: 0.66 },
  { id: 'Chakra Petch', name: 'Angular', weight: 700, digit: 0.66, dot: 0.26, minus: 0.46, height: 0.7, capital: 0.66 },
  { id: 'Orbitron', name: 'Wide', weight: 700, digit: 0.84, dot: 0.26, minus: 0.54, height: 0.72, capital: 0.82 },
  { id: 'Racing Sans One', name: 'Racing', weight: 400, digit: 0.68, dot: 0.29, minus: 0.44, height: 0.64, capital: 0.63 },
  { id: 'DSEG7', name: 'Segment', weight: 700, digit: 0.82, dot: 0.14, minus: 0.82, height: 1, capital: 0.48, words: 'Barlow Condensed' },
]

export const getFont = (id: FontId): Font => FONTS.find((f) => f.id === id)!
export const wordsFont = (id: FontId): FontId => getFont(id).words ?? id
export const fontSpec = (id: FontId, size: number) => `${getFont(id).weight} ${size}px "${id}"`

/** Every digit gets the same width, so a changing number does not jitter. */
export const charWidth = (ch: string, size: number, id: FontId): number => {
  const f = getFont(id)
  return Math.round(size * (ch === '.' ? f.dot : ch === '-' ? f.minus : f.digit))
}
export const textWidth = (text: string, size: number, id: FontId): number =>
  [...text].reduce((w, ch) => w + charWidth(ch, size, id), 0)
