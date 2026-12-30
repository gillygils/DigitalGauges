// More ready-made faces, each placed part by part. gallery.ts lists them.
import type { Bands } from './bands.ts'
import { both, every, fitNumber, fitWords, labelSize, reading, tag, unitOf } from './fit.ts'
import { textWidth, type FontId } from './fonts.ts'
import type { Collection, GalleryFace, Place } from './gallery.ts'
import type { Item, OwnColor } from './items.ts'
import { C, ticks, widest } from './layout.ts'
import { defaultScene, type Palette, type Reading, type Scene, type Theme } from './scene.ts'

/** A part without what the list fills in. */
type Part = Item extends infer T ? (T extends Item ? Omit<T, 'id' | 'own'> & { own?: OwnColor } : never) : never
type Colors = Record<Theme, Palette>

const palette = (face: string, marks: string, live: string, number: string, warn: string): Palette => ({ face, marks, live, number, warn })
const own = (day: string, night: string): OwnColor => ({ day, night })
const ONE: Place[] = [['Reading', 'boost']]

const face = (id: string, name: string, colors: Colors, places: Place[], look: Partial<Reading> | ((r: Reading) => Partial<Reading>), items: (r: Reading[]) => Part[]): GalleryFace => ({
  id, name, colors: 'own', places, build: (shows): Scene => {
    const r = shows.map((s) => { const r = reading(s); return { ...r, ...(typeof look === 'function' ? look(r) : look) } })
    return { ...defaultScene(), kind: 'custom', colors: structuredClone(colors),
      custom: { readings: r, items: items(r).map((it, i) => ({ own: null, ...it, id: i + 1 }) as Item) } }
  },
})

const number = (i: number, x: number, y: number, size: number, font: FontId, color: OwnColor = null): Part =>
  ({ type: 'number', reading: i, x, y, size, font, own: color })
const words = (i: number, show: 'name' | 'unit' | 'both', x: number, y: number, size: number, font: FontId, color: OwnColor = null): Part =>
  ({ type: 'words', reading: i, x, y, size, show, text: '', font, own: color })
const say = (text: string, x: number, y: number, size: number, font: FontId, color: OwnColor = null): Part =>
  ({ type: 'words', reading: 0, x, y, size, show: 'own', text, font, own: color })
const alert = (i: number, x: number, y: number, size: number, font: FontId, lost = '', lostSize = 24): Part =>
  ({ type: 'alert', reading: i, x, y, size, font, lost, lostSize })
const line = (x: number, y: number, length: number, angle: number, width: number, color: OwnColor = null): Part =>
  ({ type: 'line', reading: 0, x, y, length, angle, width, own: color })

/** Speed comes without limits. Anything else in its place needs its own warning word. */
const warnToo = (r: Reading, x: number, y: number, size: number, font: FontId): Part[] => (r.source === 'speed' ? [] : [alert(1, x, y, size, font)])

// ---- One reading ----

/** An old hi-fi level meter: a fan of numbers over a hidden pivot. */
const meter = face('meter', 'Meter', {
  day: palette('#F3E3B8', '#2B1D10', '#1C120A', '#2B1D10', '#B01408'),
  night: palette('#1E1002', '#E8A23C', '#FFC060', '#E8A23C', '#FF6040'),
}, ONE, { font: 'Barlow Condensed' }, ([r]) => [
  line(C, 334, 440, 0, 12, own('#2B1D10', '#8A5A1C')),
  { type: 'dial', reading: 0, x: C, y: 306, r: 240, start: 216, sweep: 108, needle: 206, marks: true, zones: true, minor: 5,
    labelEvery: every(r, 7), labelSize: labelSize(r, 40, 3), font: 'Barlow Condensed' },
  words(0, 'name', C, 372, fitWords(r.label, 'Barlow Condensed', 46, 310), 'Barlow Condensed'),
  words(0, 'unit', C, 407, 28, 'Barlow Condensed'),
  alert(0, C, 445, 40, 'Barlow Condensed', 'NO DATA', 32),
])

/** An aircraft instrument, with the exact value in a window on the left. */
const cockpit = face('cockpit', 'Cockpit', {
  day: palette('#0B0D0E', '#F4F4EA', '#FFD21E', '#FFD21E', '#FF4A38'),
  night: palette('#000000', '#B4402A', '#F0502E', '#F0502E', '#FFC8B8'),
}, ONE, { font: 'B612' }, ([r]) => [
  { type: 'dial', reading: 0, x: C, y: C, r: 236, start: 225, sweep: 270, needle: 196, marks: true, zones: true, minor: 5,
    labelEvery: every(r, 14), labelSize: labelSize(r, 32, 3), font: 'B612' },
  ...[204, 276].map((y) => line(108, y, 164, 0, 3, own('#F4F4EA', '#B4402A'))),
  ...[27, 189].map((x) => line(x, C, 74, 90, 3, own('#F4F4EA', '#B4402A'))),
  number(0, 108, C, fitNumber(r, 'B612', 66, 153), 'B612'),
  words(0, 'name', C, 164, fitWords(r.label, 'B612', 28, 130), 'B612'),
  words(0, 'unit', 108, 184, fitWords(unitOf(r).label, 'B612', 22, 130), 'B612'),
  alert(0, 108, 302, 30, 'B612'),
])

/** A race car's number board. */
const stripe = face('stripe', 'Number Board', {
  day: palette('#CDF03A', '#101010', '#101010', '#101010', '#C00014'),
  night: palette('#000000', '#8CA428', '#A0BC30', '#B4D038', '#FF5040'),
}, ONE, { font: 'Racing Sans One' }, ([r]) => [
  ...[134, 342].map((y) => line(C, y, 424, 0, 10, own('#101010', '#8CA428'))),
  { type: 'bar', reading: 0, x: C, y: C, r: 234, thick: 26, start: 148, sweep: -116, look: 'segments', marks: false },
  words(0, 'name', C, 92, fitWords(r.label, 'Racing Sans One', 52, 300), 'Racing Sans One'),
  number(0, C, 238, fitNumber(r, 'Racing Sans One', 210, 420), 'Racing Sans One'),
  words(0, 'unit', C, 367, 32, 'Racing Sans One'),
  alert(0, C, 407, 42, 'Racing Sans One'),
])

/** Stays gray and calm until a limit is passed. Then the ring turns red and the word is as large as the number. */
const lookout = face('lookout', 'Lookout', {
  day: palette('#000000', '#A8B0B6', '#7E8992', '#E4E8EA', '#FF3020'),
  night: palette('#000000', '#667078', '#5E6870', '#8C969C', '#FF3020'),
}, ONE, { font: 'Barlow Condensed', warnBar: 'fade' }, ([r]) => [
  { type: 'bar', reading: 0, x: C, y: C, r: 240, thick: 50, start: 95, sweep: 350, look: 'solid', marks: false },
  words(0, 'both', C, 118, fitWords(both(r), 'Barlow Condensed', 36, 200), 'Barlow Condensed'),
  number(0, C, 210, fitNumber(r, 'Barlow Condensed', 150, 320), 'Barlow Condensed'),
  alert(0, C, 330, 124, 'Barlow Condensed'),
])

/** Only the numerals and the needle are lit. */
const ember = face('ember', 'Ember', {
  day: palette('#000000', '#FF7A2A', '#FFB060', '#FF7A2A', '#FFE8D8'),
  night: palette('#000000', '#B0400E', '#E0601C', '#B0400E', '#FFC0A0'),
}, ONE, { font: 'Chakra Petch' }, ([r]) => [
  { type: 'dial', reading: 0, x: C, y: C, r: 240, start: 135, sweep: 270, needle: 150, marks: false, zones: true, minor: 1,
    labelEvery: every(r, 10), labelSize: Math.min(labelSize(r, 46, 3), ticks(r.min, r.max, r.step).length > 8 && r.max >= 100 && !unitOf(r).divideLabels ? 40 : 46), font: 'Chakra Petch' },
  words(0, 'name', C, 336, fitWords(r.label, 'Chakra Petch', 32, 130), 'Chakra Petch'),
  alert(0, C, 412, 40, 'Chakra Petch', 'NO DATA', 28),
])

// ---- Driving ----

/** A yellow race tach with zero at the bottom, and speed in the empty quarter. */
const clubRacer = face('club-racer', 'Club Racer', {
  day: palette('#FFC914', '#141414', '#141414', '#141414', '#B00010'),
  night: palette('#000000', '#C89A10', '#FFD040', '#E0B020', '#FF5040'),
}, [['Dial', 'rpm'], ['Number', 'speed']], { font: 'Barlow Condensed' }, ([dial, num]) => [
  { type: 'dial', reading: 0, x: C, y: C, r: 238, start: 90, sweep: 270, needle: 196, marks: true, zones: true, minor: 4,
    labelEvery: every(dial, 10), labelSize: labelSize(dial, 62, 2), font: 'Barlow Condensed' },
  words(0, 'both', C, 158, fitWords(both(dial), 'Barlow Condensed', 28, 140), 'Barlow Condensed'),
  number(1, 336, 322, fitNumber(num, 'Barlow Condensed', 112, 165), 'Barlow Condensed'),
  words(1, tag(num).show, 336, 382, fitWords(tag(num).text, 'Barlow Condensed', 30, 150), 'Barlow Condensed'),
  alert(0, 318, 424, 38, 'Barlow Condensed', dial.source === 'rpm' ? 'NO RPM' : 'NO DATA', 30),
  ...warnToo(num, 336, 270, 30, 'Barlow Condensed'),
])

const shiftBands: Bands = { bar: 'place', needle: false, number: false, strip: false, list: [
  { from: 0, to: 4500, color: { day: '#20D860', night: '#148C3C' } },
  { from: 4500, to: 6500, color: { day: '#FFC81E', night: '#A87C10' } },
  { from: 6500, to: 8000, color: { day: '#FF2A2A', night: '#D02020' } },
] }
// Numbers with a dot, or four digits, stay clear of the red limit mark beside them.
/** Lights across the top that go green, yellow, then red. */
const shiftLights = face('shift-lights', 'Shift Lights', {
  day: palette('#08080A', '#C8CCD0', '#20D860', '#FFFFFF', '#FF3A30'),
  night: palette('#000000', '#7C8084', '#148C3C', '#A8ACB0', '#FF3A30'),
}, [['Lights', 'rpm'], ['Large number', 'speed']], (r) => ({ font: 'Oxanium', bands: r.source === 'rpm' ? shiftBands : null }), ([lights, big]) => [
  { type: 'bar', reading: 0, x: C, y: C, r: 238, thick: 58, start: 180, sweep: 180, look: 'segments', marks: false },
  number(1, C, 212, fitNumber(big, 'Oxanium', 172, big.source === 'speed' ? 330 : 290), 'Oxanium'),
  words(1, tag(big).show, C, 296, fitWords(tag(big).text, 'Oxanium', 30, 330), 'Oxanium'),
  line(C, 326, 360, 0, 3),
  number(0, 214, 368, fitNumber(lights, 'Oxanium', 72, 190), 'Oxanium'),
  words(0, 'name', lights.label.length > 3 ? 370 : 340, 368, fitWords(lights.label, 'Oxanium', 26, 116), 'Oxanium'),
  alert(0, C, 428, 40, 'Oxanium'),
  ...warnToo(big, C, 134, 28, 'Oxanium'),
])

const teal = own('#2CF0DC', '#17887C'), amber = own('#FFB428', '#A06A10')
/** The glowing blocks and segment numbers of a 1980s digital dash. */
const eighties = face('eighties', 'Eighties Dash', {
  day: palette('#020A0C', '#8CD8D0', '#2CF0DC', '#2CF0DC', '#FF4A30'),
  night: palette('#000000', '#3C807A', '#17887C', '#17887C', '#FF4A30'),
}, [['Large number', 'speed'], ['Bars', 'rpm'], ['Left', 'coolant_temp'], ['Right', 'fuel_pressure']], { font: 'DSEG7' }, ([big, bars, left, right]) => [
  ...[236, 214, 192].map((r, i): Part => ({ type: 'bar', reading: 1, x: C, y: C, r, thick: 18, start: 166, sweep: 208, look: 'segments', marks: false, own: i ? teal : amber })),
  words(1, 'both', C, 90, fitWords(both(bars), 'DSEG7', 26, 170), 'DSEG7'),
  number(0, C, 184, fitNumber(big, 'DSEG7', 112, big.source === 'speed' ? 290 : 262), 'DSEG7'),
  // Speed comes without limits. Anything else needs its own warning word.
  ...(big.source === 'speed' ? [words(0, 'unit', C, 266, 30, 'DSEG7')] : [words(0, 'both', 196, 266, fitWords(both(big), 'DSEG7', 28, 190), 'DSEG7'), alert(0, 350, 266, 30, 'DSEG7')]),
  line(C, 294, 380, 0, 3, teal),
  line(C, 376, 150, 90, 3, teal),
  number(2, 160, 340, fitNumber(left, 'DSEG7', 52, 140), 'DSEG7', amber),
  number(3, 320, 340, fitNumber(right, 'DSEG7', 52, 140), 'DSEG7', amber),
  words(2, 'both', 166, 388, fitWords(both(left), 'DSEG7', 28, 134), 'DSEG7'),
  words(3, 'both', 314, 388, fitWords(both(right), 'DSEG7', 28, 134), 'DSEG7'),
  alert(2, 186, 422, 30, 'DSEG7'),
  alert(3, 294, 422, 30, 'DSEG7'),
  alert(1, C, 116, 26, 'DSEG7', bars.source === 'rpm' ? 'NO RPM' : 'NO DATA', 26),
])

// ---- Engine ----

/** Two needles back to back. Both rise together when all is well. */
const twin = face('twin', 'Twin Needle', {
  day: palette('#3A0D14', '#F6E9CC', '#F6E9CC', '#F6E9CC', '#FF8060'),
  night: palette('#0C0204', '#B89A68', '#E8C888', '#B89A68', '#FF6040'),
}, [['Left', 'oil_pressure'], ['Right', 'coolant_temp']], { font: 'Barlow Condensed' }, (all) => [
  line(C, C, 400, 90, 3),
  ...all.flatMap((r, i): Part[] => {
    const side = i ? 1 : -1
    return [
      { type: 'dial', reading: i, x: C + side * 34, y: C, r: 200, start: i ? 58 : 122, sweep: i ? -116 : 116, needle: 158, marks: true, zones: true, minor: 4,
        labelEvery: every(r, 6), labelSize: labelSize(r, 36, 3), font: 'Barlow Condensed' },
      words(i, 'name', C + side * 58, 84, fitWords(r.label, 'Barlow Condensed', 40, 104), 'Barlow Condensed'),
      words(i, 'unit', C + side * 58, 118, fitWords(unitOf(r).label, 'Barlow Condensed', 28, 72), 'Barlow Condensed'),
      alert(i, C + side * 56, 384, 40, 'Barlow Condensed', 'NO DATA', 28),
    ]
  }),
])

const RING_COLORS = [own('#38B6FF', '#1F6C9C'), own('#B4F02C', '#6C901C'), own('#FF7AC8', '#A04A7C')]
/** Three half rings, each matching the color of its number. */
const rings = face('rings', 'Rings', {
  day: palette('#000000', '#FFFFFF', '#38B6FF', '#FFFFFF', '#FF3B30'),
  night: palette('#000000', '#8C9498', '#1F6C9C', '#A0A8AC', '#FF3B30'),
}, [['Outer ring', 'coolant_temp'], ['Middle ring', 'oil_pressure'], ['Inner ring', 'battery']], { font: 'Barlow Condensed', warnBar: 'whole' }, (all) => all.flatMap((r, i): Part[] => {
  const y = 116 + i * 120
  return [
    { type: 'bar', reading: i, x: C, y: C, r: 238 - i * 46, thick: 38, start: 90, sweep: -180, look: 'solid', marks: false, own: RING_COLORS[i] },
    number(i, 150, y, fitNumber(r, 'Barlow Condensed', 84, 170), 'Barlow Condensed'),
    words(i, 'both', 150, y + 46, fitWords(both(r), 'Barlow Condensed', 24, 150), 'Barlow Condensed', RING_COLORS[i]),
    alert(i, 268, C + (i - 1) * 62, 40, 'Barlow Condensed'),
  ]
}))

/** Four plain rows. A row in trouble turns red and says HIGH or LOW. */
const checkList = face('check-list', 'Check List', {
  day: palette('#E8ECEE', '#14181C', '#14181C', '#14181C', '#C40018'),
  night: palette('#000000', '#788490', '#A4B0BC', '#A4B0BC', '#FF4A3C'),
}, [['First row', 'oil_pressure'], ['Second row', 'coolant_temp'], ['Third row', 'fuel_pressure'], ['Fourth row', 'battery']], { font: 'Barlow Condensed' }, (all) => [
  ...[152, 240, 328].map((y) => line(C, y, y === 240 ? 440 : 390, 0, 3)),
  ...all.flatMap((r, i): Part[] => {
    const y = [108, 196, 284, 372][i]
    const size = fitNumber(r, r.font, 88, 149), w = textWidth(widest(r), size, r.font)
    const name = fitWords(r.label, r.font, 34, 118)
    return [
      words(i, 'name', 82 + (r.label.length * name * 0.48) / 2, y, name, 'Barlow Condensed'),
      number(i, 408 - w / 2, y, size, 'Barlow Condensed'),
      alert(i, Math.min(236, 408 - w - 28), y, 30, 'Barlow Condensed'),
    ]
  }),
])

const mixture: Bands = { bar: 'off', needle: false, number: true, strip: true, list: [
  { from: 10, to: 13.5, color: { day: '#4AA8FF', night: '#2A6CB8' } },
  { from: 13.5, to: 16, color: { day: '#2FD070', night: '#1F9A52' } },
  { from: 16, to: 20, color: { day: '#FF4A3D', night: '#D03A2C' } },
] }
/** What to watch on a hard pull. The colors are the app's example ranges, not tuning advice. */
const tuner = face('tuner', 'Tuner', {
  day: palette('#0A0A0C', '#E8ECF0', '#FFFFFF', '#FFFFFF', '#FF4A3D'),
  night: palette('#000000', '#8C9094', '#D0D4D8', '#A8ACB0', '#FF4A3D'),
}, [['Top', 'lambda'], ['Left', 'boost'], ['Right', 'fuel_pressure']], (r) => ({ font: 'Chakra Petch', bands: r.source === 'lambda' ? mixture : null }), ([top, left, right]) => [
  // The dials only draw their color strips, side by side as one wide band.
  ...[238, 228, 218].map((r): Part => ({ type: 'dial', reading: 0, x: C, y: C, r, start: 188, sweep: 164, needle: 0, marks: false, zones: true, minor: 1, labelEvery: 0, labelSize: 20, font: 'Chakra Petch' })),
  { type: 'bar', reading: 0, x: C, y: C, r: 238, thick: 42, start: 188, sweep: 164, look: 'marker', marks: false },
  words(0, top.source === 'lambda' ? 'name' : 'both', C, 82, fitWords(both(top), 'Chakra Petch', 28, 190), 'Chakra Petch'),
  number(0, C, 156, fitNumber(top, 'Chakra Petch', 128, 290), 'Chakra Petch'),
  ...(top.source === 'lambda' ? [say('RICH', 92, 226, 24, 'Chakra Petch', own('#4AA8FF', '#2A6CB8')), say('LEAN', 388, 226, 24, 'Chakra Petch', own('#FF4A3D', '#D03A2C'))] : []),
  alert(0, C, 226, 36, 'Chakra Petch'),
  line(C, 258, 440, 0, 3),
  line(C, 356, 190, 90, 3),
  number(1, 142, 308, fitNumber(left, 'Chakra Petch', 68, 192), 'Chakra Petch'),
  number(2, 332, 308, fitNumber(right, 'Chakra Petch', 68, 180), 'Chakra Petch'),
  words(1, 'both', 150, 358, fitWords(both(left), 'Chakra Petch', 24, 160), 'Chakra Petch'),
  words(2, 'both', 330, 358, fitWords(both(right), 'Chakra Petch', 24, 160), 'Chakra Petch'),
  alert(1, 180, 402, 34, 'Chakra Petch'),
  alert(2, 300, 402, 34, 'Chakra Petch'),
])

export const MORE: Collection[] = [
  { id: 'character', name: 'Character', about: 'Five very different looks, for any one reading.', faces: [meter, cockpit, stripe, lookout, ember] },
  { id: 'drive', name: 'Out Driving', about: 'Speed and RPM together, from race car to 1980s dash.', faces: [clubRacer, shiftLights, eighties] },
  { id: 'engine', name: 'Engine Watch', about: 'Two, three or four engine readings, to see that all is well.', faces: [twin, rings, checkList, tuner] },
]
