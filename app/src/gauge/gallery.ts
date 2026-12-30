// The ready-made faces people can pick from.
import { ANIMATIONS } from './gallery-animated.ts'
import { unlock } from './edit.ts'
import type { Item } from './items.ts'
import { C } from './layout.ts'
import { PRESETS, animatedScene, defaultReading, defaultScene, type BarStyle, type Reading, type Scene, type Style } from './scene.ts'
import type { FontId } from './fonts.ts'
import { MORE } from './gallery-more.ts'
import { sourceOf, type Shows, type UsualId } from './sources.ts'

export interface GalleryFace {
  id: string
  name: string
  /** The color set it is shown in. */
  colors: string
  build: (source: UsualId) => Scene
}

export interface Collection {
  id: string
  name: string
  about: string
  /** Whether the one reading can be chosen before adding. */
  anyReading: boolean
  faces: GalleryFace[]
}

export const colorSet = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.colors)
/** A part without what the list fills in. */
type Part = Item extends infer T ? (T extends Item ? Omit<T, 'id' | 'own'> : never) : never
const reading = (source: UsualId, look: Partial<Reading> = {}): Reading => ({ ...defaultReading(source), ...look })

const single = (id: string, name: string, style: Style, colors: string, font: FontId = 'Barlow Condensed', bar: BarStyle = 'solid'): GalleryFace => ({
  id, name, colors, build: (source) => ({ ...defaultScene(), style, colors: colorSet(colors), single: reading(source, { font, bar }) }),
})
const four = (id: string, name: string, colors: string, styles: Style[], font: FontId = 'Barlow Condensed', bar: BarStyle = 'solid'): GalleryFace => ({
  id, name, colors, build: () => {
    const s = defaultScene()
    return { ...s, kind: 'quad', colors: colorSet(colors), quadStyles: styles, quad: s.quad.map((r) => ({ ...r, font, bar })) }
  },
})
const all = (style: Style): Style[] => [style, style, style, style]

/** A face made of freely placed parts. */
const placed = (id: string, name: string, colors: string, readings: () => Reading[], items: () => Part[]): GalleryFace => ({
  id, name, colors, build: () => {
    const r = readings()
    return { ...defaultScene(), kind: 'custom', colors: colorSet(colors),
      custom: { readings: r, items: items().map((it, i) => ({ ...it, id: i + 1, own: null }) as Item) } }
  },
})

/** RPM around the rim, and speed as a large number. */
const tachArc = (id: string, name: string, colors: string, font: FontId, look: 'solid' | 'segments' | 'fine', size: number) =>
  placed(id, name, colors, () => [reading('rpm', { font }), reading('speed', { font })], () => [
    { type: 'bar', reading: 0, x: C, y: C, r: 232, thick: 34, start: 135, sweep: 270, look, marks: true },
    { type: 'number', reading: 1, x: C, y: 226, size, font },
    { type: 'words', reading: 1, x: C, y: 330, size: 36, show: 'unit', text: '', font },
    { type: 'words', reading: 0, x: C, y: 112, size: 28, show: 'name', text: '', font },
    { type: 'alert', reading: 0, x: C, y: 410, size: 40, lost: 'NO DATA', lostSize: 28, font },
  ] as Part[])

const tachDial = (id: string, name: string, colors: string, font: FontId): GalleryFace => ({
  id, name, colors, build: () => {
    const from = { ...defaultScene(), style: 'combo' as const, single: reading('rpm', { font }) }
    const { readings, items } = unlock(from)
    const next = items.map((it): Item => it.type === 'number' ? { ...it, reading: 1, size: Math.min(it.size, 80) }
      : it.type === 'alert' ? { ...it, y: 432, size: 30, lost: 'NO DATA', lostSize: 26 } : it)
    next.push({ type: 'words', id: 99, own: null, reading: 1, x: C, y: 389, size: 26, show: 'unit', text: '', font })
    return { ...from, kind: 'custom', colors: colorSet(colors), custom: { readings: [...readings, reading('speed', { font })], items: next } }
  },
})

/** Two readings, one above the other, each with its own half of the rim. */
const pair = (id: string, name: string, colors: string, a: UsualId, b: UsualId, font: FontId, look: 'solid' | 'segments' | 'fine', size: number) =>
  placed(id, name, colors, () => [reading(a, { font }), reading(b, { font })], () => [
    { type: 'line', reading: 0, x: C, y: C, length: 360, angle: 0, width: 2 },
    ...[0, 1].flatMap((i) => {
      const up = i ? 1 : -1
      return [
        { type: 'bar', reading: i, x: C, y: C, r: 232, thick: 26, start: i ? 170 : 190, sweep: i ? -160 : 160, look, marks: false },
        { type: 'number', reading: i, x: C, y: C + up * 62, size, font },
        { type: 'words', reading: i, x: C, y: C + up * 128, size: 28, show: 'both', text: '', font },
        { type: 'alert', reading: i, x: C, y: C + up * 168, size: 30, lost: '', lostSize: 24, font },
      ]
    }),
  ] as Part[])

export const GALLERY: Collection[] = [
  { id: 'classic', name: 'Classic Dial', about: 'A needle and a full dial, for any one reading.', anyReading: true, faces: [
    single('black', 'Black', 'analog', 'black'), single('white', 'White', 'analog', 'white', 'B612'), single('cream', 'Cream', 'analog', 'cream', 'Oxanium'),
    single('blue', 'Blue', 'analog', 'blue'), single('green', 'Green', 'analog', 'green', 'Chakra Petch'), single('race', 'Race', 'analog', 'white', 'Racing Sans One'),
  ] },
  { id: 'combo', name: 'Dial and Number', about: 'A needle for a quick glance, and a number to be exact.', anyReading: true, faces: [
    single('black', 'Black', 'combo', 'black'), single('white', 'White', 'combo', 'white', 'Oxanium'), single('cream', 'Cream', 'combo', 'cream'),
  ] },
  { id: 'digital', name: 'Digital', about: 'One large number with a bar around it.', anyReading: true, faces: [
    single('solid', 'Solid', 'digital', 'black'), single('segments', 'Segments', 'digital', 'blue', 'Oxanium', 'segments'), single('fine', 'Fine Lines', 'digital', 'green', 'Chakra Petch', 'fine'),
    single('thin', 'Thin', 'digital', 'white', 'Barlow Condensed', 'thin'), single('retro', 'Retro', 'digital', 'cream', 'DSEG7', 'segments'), single('plain', 'Number Only', 'digital', 'black', 'Racing Sans One', 'none'),
  ] },
  { id: 'tach', name: 'Tach and Speed', about: 'Engine RPM around the edge, with your speed in the middle.', anyReading: false, faces: [
    tachArc('arc', 'Arc', 'black', 'Barlow Condensed', 'solid', 170), tachArc('segments', 'Segments', 'blue', 'Oxanium', 'segments', 140), tachDial('dial', 'Dial', 'white', 'Barlow Condensed'),
  ] },
  { id: 'pair', name: 'Two Readings', about: 'Two numbers that belong together, one above the other.', anyReading: false, faces: [
    pair('boost-afr', 'Boost and AFR', 'black', 'boost', 'lambda', 'Barlow Condensed', 'solid', 104),
    pair('oil-water', 'Oil and Water', 'green', 'oil_pressure', 'coolant_temp', 'Oxanium', 'segments', 96),
    pair('fuel-volts', 'Fuel and Volts', 'cream', 'fuel_pressure', 'battery', 'Barlow Condensed', 'fine', 104),
  ] },
  { id: 'four', name: 'Four Readings', about: 'Speed, RPM, boost and oil pressure at once. Change any of them after adding.', anyReading: false, faces: [
    four('digital', 'Digital', 'black', all('digital')), four('segments', 'Segments', 'blue', all('digital'), 'Oxanium', 'segments'), four('dials', 'Dials', 'white', all('analog')),
    four('combo', 'Combo', 'black', all('combo')), four('mixed', 'Mixed', 'green', ['digital', 'digital', 'combo', 'combo']), four('fine', 'Fine Lines', 'cream', all('digital'), 'Barlow Condensed', 'fine'),
  ] },
  ...MORE,
  { id: 'animated', name: 'Animated', about: 'Faces that move with the reading.', anyReading: false,
    faces: ANIMATIONS.map((a) => ({ id: a.id, name: a.name, colors: 'own', build: () => animatedScene(a.id) })) },
]

/** What a picked face is called once it is yours. */
export const galleryName = (c: Collection, f: GalleryFace, r: Shows): string =>
  c.id === 'pair' || c.id === 'animated' || MORE.includes(c) && !c.anyReading ? f.name : c.anyReading ? `${r.custom?.name ?? sourceOf(r).label.replace(/\w+/g, (w, at) => (w === 'RPM' || w === 'AFR' ? w : at ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()))} ${f.name}` : `${c.name} ${f.name}`
