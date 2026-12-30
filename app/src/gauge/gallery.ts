// The ready-made faces people can pick from.
import { ANIMATIONS } from './gallery-animated.ts'
import { unlock } from './edit.ts'
import { fitNumber, fitWords, reading, tag } from './fit.ts'
import { isOriginal } from './picks.ts'
import type { Item } from './items.ts'
import { C } from './layout.ts'
import { PRESETS, animatedScene, defaultScene, type BarStyle, type Reading, type Scene, type Style } from './scene.ts'
import type { FontId } from './fonts.ts'
import { MORE } from './gallery-more.ts'
import { sourceOf, type Shows, type UsualId } from './sources.ts'

export interface GalleryFace {
  id: string
  name: string
  /** The color set it is shown in. */
  colors: string
  /** Where it shows a reading, and which one it comes with. None if they cannot be changed. */
  places: Place[]
  /** One reading for each place. */
  build: (shows: Shows[]) => Scene
}
export type Place = readonly [name: string, own: UsualId]
export const ownOf = (f: GalleryFace): UsualId[] => f.places.map(([, id]) => id)
export const ownShows = (f: GalleryFace): Shows[] => ownOf(f).map((source) => ({ source }))

export interface Collection {
  id: string
  name: string
  about: string
  faces: GalleryFace[]
}

export const colorSet = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.colors)
/** A part without what the list fills in. */
type Part = Item extends infer T ? (T extends Item ? Omit<T, 'id' | 'own'> : never) : never
/** For a face with one reading. */
export const ONE: Place[] = [['Reading', 'boost']]

const single = (id: string, name: string, style: Style, colors: string, font: FontId = 'Barlow Condensed', bar: BarStyle = 'solid'): GalleryFace => ({
  id, name, colors, places: ONE, build: ([s]) => ({ ...defaultScene(), style, colors: colorSet(colors), single: reading(s, { font, bar }) }),
})
const four = (id: string, name: string, colors: string, styles: Style[], font: FontId = 'Barlow Condensed', bar: BarStyle = 'solid'): GalleryFace => ({
  id, name, colors, places: [['Top left', 'speed'], ['Top right', 'rpm'], ['Bottom left', 'boost'], ['Bottom right', 'oil_pressure']],
  build: (shows) => ({ ...defaultScene(), kind: 'quad', colors: colorSet(colors), quadStyles: styles, quad: shows.map((s) => reading(s, { font, bar })) }),
})
const all = (style: Style): Style[] => [style, style, style, style]

/** A face made of freely placed parts. */
const placed = (id: string, name: string, colors: string, font: FontId, places: Place[], items: (r: Reading[]) => Part[]): GalleryFace => ({
  id, name, colors, places, build: (shows) => {
    const r = shows.map((s) => reading(s, { font }))
    return { ...defaultScene(), kind: 'custom', colors: colorSet(colors),
      custom: { readings: r, items: items(r).map((it, i) => ({ ...it, id: i + 1, own: null }) as Item) } }
  },
})

const EDGE: Place[] = [['Edge', 'rpm'], ['Middle', 'speed']]
/** RPM around the rim, and speed as a large number. */
const tachArc = (id: string, name: string, colors: string, font: FontId, look: 'solid' | 'segments' | 'fine', size: number) =>
  placed(id, name, colors, font, EDGE, ([rim, mid]) => [
    { type: 'bar', reading: 0, x: C, y: C, r: 232, thick: 34, start: 135, sweep: 270, look, marks: true },
    { type: 'number', reading: 1, x: C, y: 226, size: fitNumber(mid, font, size, 340), font },
    { type: 'words', reading: 1, x: C, y: 330, size: fitWords(tag(mid).text, font, 36, 270), show: tag(mid).show, text: '', font },
    { type: 'words', reading: 0, x: C, y: 112, size: fitWords(tag(rim).text, font, 28, 220), show: tag(rim).show, text: '', font },
    { type: 'alert', reading: 0, x: C, y: 410, size: 40, lost: 'NO DATA', lostSize: 28, font },
    // Speed comes without limits, and anything else needs its own warning word.
    ...(mid.source === 'speed' ? [] : [{ type: 'alert', reading: 1, x: C, y: 370, size: 28, lost: '', lostSize: 24, font }]),
  ] as Part[])

const tachDial = (id: string, name: string, colors: string, font: FontId): GalleryFace => ({
  id, name, colors, places: EDGE, build: ([rim, middle]) => {
    const from = { ...defaultScene(), style: 'combo' as const, single: reading(rim, { font }) }
    const mid = reading(middle, { font })
    const { readings, items } = unlock(from)
    const next = items.map((it): Item => it.type === 'number' ? { ...it, reading: 1, size: fitNumber(mid, font, Math.min(it.size, 80), 150) }
      : it.type === 'alert' ? { ...it, y: 432, size: 30, lost: 'NO DATA', lostSize: 26 }
      // The bottom has the middle reading's words.
      : it.type === 'words' && it.show === 'unit' ? { ...it, y: 184, size: Math.min(it.size, 24) } : it)
    next.push({ type: 'words', id: 99, own: null, reading: 1, x: C, y: 389, size: fitWords(tag(mid).text, font, 26, 150), show: tag(mid).show, text: '', font })
    if (mid.source !== 'speed') next.push({ type: 'alert', id: 100, own: null, reading: 1, x: C, y: 300, size: 28, lost: '', lostSize: 24, font })
    return { ...from, kind: 'custom', colors: colorSet(colors), custom: { readings: [...readings, mid], items: next } }
  },
})

/** Two readings, one above the other, each with its own half of the rim. */
const pair = (id: string, name: string, colors: string, a: UsualId, b: UsualId, font: FontId, look: 'solid' | 'segments' | 'fine', size: number) =>
  placed(id, name, colors, font, [['Top', a], ['Bottom', b]], (all) => [
    { type: 'line', reading: 0, x: C, y: C, length: 360, angle: 0, width: 2 },
    ...all.flatMap((r, i) => {
      const up = i ? 1 : -1
      return [
        { type: 'bar', reading: i, x: C, y: C, r: 232, thick: 26, start: i ? 170 : 190, sweep: i ? -160 : 160, look, marks: false },
        { type: 'number', reading: i, x: C, y: C + up * 62, size: fitNumber(r, font, size, 330), font },
        { type: 'words', reading: i, x: C, y: C + up * 128, size: fitWords(tag(r).text, font, 28, 250), show: 'both', text: '', font },
        { type: 'alert', reading: i, x: C, y: C + up * 168, size: 30, lost: '', lostSize: 24, font },
      ]
    }),
  ] as Part[])

export const GALLERY: Collection[] = [
  { id: 'classic', name: 'Classic Dial', about: 'A needle and a full dial, for any one reading.', faces: [
    single('black', 'Black', 'analog', 'black'), single('white', 'White', 'analog', 'white', 'B612'), single('cream', 'Cream', 'analog', 'cream', 'Oxanium'),
    single('blue', 'Blue', 'analog', 'blue'), single('green', 'Green', 'analog', 'green', 'Chakra Petch'), single('race', 'Race', 'analog', 'white', 'Racing Sans One'),
  ] },
  { id: 'combo', name: 'Dial and Number', about: 'A needle for a quick glance, and a number to be exact.', faces: [
    single('black', 'Black', 'combo', 'black'), single('white', 'White', 'combo', 'white', 'Oxanium'), single('cream', 'Cream', 'combo', 'cream'),
  ] },
  { id: 'digital', name: 'Digital', about: 'One large number with a bar around it.', faces: [
    single('solid', 'Solid', 'digital', 'black'), single('segments', 'Segments', 'digital', 'blue', 'Oxanium', 'segments'), single('fine', 'Fine Lines', 'digital', 'green', 'Chakra Petch', 'fine'),
    single('thin', 'Thin', 'digital', 'white', 'Barlow Condensed', 'thin'), single('retro', 'Retro', 'digital', 'cream', 'DSEG7', 'segments'), single('plain', 'Number Only', 'digital', 'black', 'Racing Sans One', 'none'),
  ] },
  { id: 'tach', name: 'Tach and Speed', about: 'Engine RPM around the edge, with your speed in the middle. Or any other two.', faces: [
    tachArc('arc', 'Arc', 'black', 'Barlow Condensed', 'solid', 170), tachArc('segments', 'Segments', 'blue', 'Oxanium', 'segments', 140), tachDial('dial', 'Dial', 'white', 'Barlow Condensed'),
  ] },
  { id: 'pair', name: 'Two Readings', about: 'Two numbers that belong together, one above the other.', faces: [
    pair('boost-afr', 'Boost and AFR', 'black', 'boost', 'lambda', 'Barlow Condensed', 'solid', 104),
    pair('oil-water', 'Oil and Water', 'green', 'oil_pressure', 'coolant_temp', 'Oxanium', 'segments', 96),
    pair('fuel-volts', 'Fuel and Volts', 'cream', 'fuel_pressure', 'battery', 'Barlow Condensed', 'fine', 104),
  ] },
  { id: 'four', name: 'Four Readings', about: 'Any four readings at once.', faces: [
    four('digital', 'Digital', 'black', all('digital')), four('segments', 'Segments', 'blue', all('digital'), 'Oxanium', 'segments'), four('dials', 'Dials', 'white', all('analog')),
    four('combo', 'Combo', 'black', all('combo')), four('mixed', 'Mixed', 'green', ['digital', 'digital', 'combo', 'combo']), four('fine', 'Fine Lines', 'cream', all('digital'), 'Barlow Condensed', 'fine'),
  ] },
  ...MORE,
  { id: 'animated', name: 'Animated', about: 'Faces that move with the reading.',
    faces: ANIMATIONS.map((a) => ({ id: a.id, name: a.name, colors: 'own', places: [], build: () => animatedScene(a.id) })) },
]

/** "OIL TEMP" as "Oil temp". */
const short = (r: Shows): string => r.custom?.name ??
  sourceOf(r).label.replace(/\w+/g, (w, at) => (w === 'RPM' || w === 'AFR' ? w : at ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()))

/** What a picked face is called once it is yours. A name must not promise a reading that is not there. */
export function galleryName(c: Collection, f: GalleryFace, shows: Shows[]): string {
  if (f.places.length === 1) return `${short(shows[0])} ${f.name}`
  if (c.id === 'animated' || MORE.includes(c)) return f.name
  if (c.id === 'four') return `${c.name} ${f.name}`
  const original = isOriginal(ownOf(f), shows)
  const two = shows.map(short).join(' and ')
  return c.id === 'pair' ? (original ? f.name : two) : `${original ? c.name : two} ${f.name}`
}
