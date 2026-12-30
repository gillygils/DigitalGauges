// Three umbrella faces for coolant temperature. The types and rules are in
// animation.ts. The pictures are drawn in stand-in colors, and each stage gives
// them its own.
import type { AnimatedPart, Animation, AnimationTools, Art, Look, Shade } from './animation.ts'
import type { Palette } from './scene.ts'

type Ctx = CanvasRenderingContext2D
type Point = [x: number, y: number]
const C = 240, FONT = '"Barlow Condensed"'
export const palette = (face: string, number: string, warn: string): Palette => ({ face, marks: '#FFFFFF', live: '#FF7A00', number, warn })
type Places = [x: number, from: number | undefined, to: number | undefined][]
/** A sign right behind the number, at one place for each count of digits. The places change one gap below the value
    where the number gets another digit, so a sign can be a little far from the number but never on it. */
export const sign = (gap: number, text: string, y: number, size: number, outline: number, places: Places): AnimatedPart[] =>
  places.map(([x, from, to]) => ({ type: 'label', text, x, y, size, color: 'number', outline,
    show: { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), gap } }))

// ---- Colors ----

const TINTS: Animation['tints'] = {
  cold: { name: 'Umbrella, cold', day: '#2E7FD0', night: '#1C4C7C' }, normal: { name: 'Umbrella, normal', day: '#F2E6C8', night: '#8C7C5C' }, hot: { name: 'Umbrella, too hot', day: '#E23A2C', night: '#8C2018' },
  shaft: { name: 'Shaft', day: '#D9DEE4', night: '#84888C' }, hook: { name: 'Hook', day: '#C07A34', night: '#70461E' }, lines: { name: 'Lines', day: '#0A0E16', night: '#040608' },
  sky: { name: 'Sky', day: '#0A162C', night: '#03070E' },
}
const RAINY: Animation['tints'] = { storm: { name: 'Rainy sky', day: '#1E242E', night: '#090B0E' } }
const LAST: Animation['tints'] = {
  rain: { name: 'Rain', day: '#9CD0F8', night: '#3E5C74' }, alarm: { name: 'HIGH', day: '#FF5A48', night: '#D8442E' }, words: { name: 'COOLANT', day: '#9CC8E8', night: '#54708A' },
  lost: { name: 'NO DATA', day: '#FF5A48', night: '#D04418' }, outline: { name: 'Outline', day: '#000000', night: '#000000' },
}
const LINES: Shade = ['#0A0E16', '#040608', 'lines'], SHAFT: Shade = ['#D9DEE4', '#84888C', 'shaft']
type Tone = 'cold' | 'normal' | 'hot'
const TONES: Tone[] = ['cold', 'normal', 'hot']
/** A light and a dark panel, and numbers that can be read on them. */
const PANEL: Record<Tone, [Shade, Shade, Shade]> = {
  cold: [['#2E7FD0', '#1C4C7C', 'cold'], ['#2468B0', '#153C64', 'cold'], ['#FFFFFF', '#B0B8C0', { on: 'cold' }]],
  normal: [['#F2E6C8', '#8C7C5C', 'normal'], ['#DCCBA0', '#786A4C', 'normal'], ['#14202E', '#080C10', { on: 'normal' }]],
  hot: [['#E23A2C', '#8C2018', 'hot'], ['#BE2A20', '#701610', 'hot'], ['#FFFFFF', '#C8B0A8', { on: 'hot' }]],
}
/** Stand-in colors: two panels, lines, the metal tip, numbers, the edge around them, and the numbers that are too hot. */
const K = { a: '#FF0000', b: '#00FF00', lines: '#000000', tip: '#0000FF', ink: '#FFFF00', edge: '#FF00FF', high: '#00FFFF' }
const KEYS = Object.values(K)
const canopy = (t: Tone): Shade[] => {
  const [a, b, ink] = PANEL[t]
  return [a, b, LINES, SHAFT, ink, a, t === 'normal' ? ['#B80018', '#4C0008', 'hot'] : ink]
}
const looks = ({ stage }: AnimationTools, colors: (t: Tone) => Shade[]): Look[] => [1, 2].map((i) => ({ show: stage(i), colors: colors(TONES[i]) }))

// ---- Drawing ----

/** The dial in each unit, with the same places for the numbers. */
const dial = (unit: string, wide: number, labels: number) => {
  const [middle, step] = unit === 'c' ? [90, 10] : [200, 20]
  const first = -(labels - 1) / 2
  return { min: middle - wide * step, max: middle + wide * step, step, numbers: Array.from({ length: labels }, (_, i) => ({ n: middle + (first + i) * step, place: first + i })) }
}
const rad = (deg: number) => (deg * Math.PI) / 180
const around = (deg: number, r: number): Point => [C + Math.sin(rad(deg)) * r, C - Math.cos(rad(deg)) * r]

function digits(x: Ctx, n: number, [px, py]: Point, size: number, fill: string, edge: string | null, width = 8) {
  x.font = `600 ${size}px ${FONT}`
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  x.lineJoin = 'round'
  const y = py + size * 0.35
  if (edge) { x.lineWidth = width; x.strokeStyle = edge; x.strokeText(String(n), px, y) }
  x.fillStyle = fill
  x.fillText(String(n), px, y)
}

/** An umbrella from the side: `panels` strips from the top to a wavy lower edge. `side` is where each strip meets the edge. */
function dome(x: Ctx, panels: number, top: Point, side: (u: number) => Point, bend: (u: number) => Point, wave: number) {
  const u = (i: number) => (i / panels) * 2 - 1
  x.lineJoin = x.lineCap = 'round'
  x.lineWidth = 3
  x.strokeStyle = K.lines
  for (let i = 0; i < panels; i++) {
    const [a, b] = [side(u(i)), side(u(i + 1))]
    x.beginPath()
    x.moveTo(...top)
    x.quadraticCurveTo(...bend(u(i)), ...a)
    x.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - wave, ...b)
    x.quadraticCurveTo(...bend(u(i + 1)), ...top)
    x.closePath()
    x.fillStyle = i % 2 ? K.b : K.a
    x.fill()
    x.stroke()
  }
  x.strokeStyle = K.tip
  x.lineWidth = 7
  x.beginPath()
  x.moveTo(top[0], top[1] - 2)
  x.lineTo(top[0], top[1] - 13)
  x.stroke()
}

const H = { lines: '#000000', shaft: '#0000FF', hook: '#00FF00', tip: '#FF0000' }
const HANDLE: Shade[] = [LINES, SHAFT, ['#C07A34', '#70461E', 'hook'], ['#FFFFFF', '#A4A8AC', 'shaft']]
/** The shaft from `up` above the middle, and the hook that ends `down` below it. */
function shaft(x: Ctx, up: number, down: number, r: number, c: { lines: string; shaft: string; hook: string }) {
  x.lineCap = 'round'
  for (const [color, width] of [[c.lines, 17], [c.shaft, 9]] as const) {
    x.strokeStyle = color; x.lineWidth = width
    x.beginPath(); x.moveTo(0, -up); x.lineTo(0, down - 36); x.stroke()
  }
  for (const [color, width] of [[c.lines, 23], [c.hook, 15]] as const) {
    x.strokeStyle = color; x.lineWidth = width
    x.beginPath(); x.moveTo(0, down - 44); x.lineTo(0, down - r); x.arc(r, down - r, r, Math.PI, 0, true); x.lineTo(2 * r, down - r - 7); x.stroke()
  }
}
/** The handle as a needle, with an arrow at the end that points. */
function handle(up: number, down: number, r: number): { art: Art; pivot: { x: number; y: number } } {
  const pivot = { x: 18, y: up + 30 }
  return { pivot, art: { w: 2 * r + 34, h: up + down + 44, frames: 1, scale: 1, colors: HANDLE, keys: Object.values(H), draw: (x) => {
    x.translate(pivot.x, pivot.y)
    shaft(x, up, down, r, H)
    x.beginPath(); x.moveTo(0, -up - 22); x.lineTo(12, -up + 6); x.lineTo(-12, -up + 6); x.closePath()
    x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = H.lines; x.stroke(); x.fillStyle = H.tip; x.fill()
    x.beginPath(); x.arc(0, 0, 15, 0, 7); x.fillStyle = H.lines; x.fill()
    x.beginPath(); x.arc(0, 0, 10, 0, 7); x.fillStyle = H.shaft; x.fill()
  } } }
}
const sky: Art = { w: 480, h: 480, frames: 1, scale: 1, solid: true, colors: [['#0A162C', '#03070E', 'sky']], draw: (x) => { x.fillStyle = '#0A162C'; x.fillRect(0, 0, 480, 480) } }
const skies = ({ stage }: AnimationTools): AnimatedPart => ({ type: 'base', art: sky, looks: [{ show: stage(2), colors: [['#1E242E', '#090B0E', 'storm']] }] })

/** Drops that jump off the top of the dome, over and over. */
const DROPS: Point[] = [[30, 158], [54, 108], [92, 66], [140, 37], [194, 22], [286, 22], [340, 37], [388, 66], [426, 108], [450, 158]]
const splash: Art = { w: 232, h: 84, frames: 8, scale: 2, colors: [['#9CD0F8', '#3E5C74', 'rain']], draw: (x, f) => {
  x.translate(-8, 0)
  x.fillStyle = '#9CD0F8'
  DROPS.forEach(([px, py], i) => {
    const p = ((f + i * 3) % 8) / 8
    if (p < 0.8) for (const d of [-1, 1]) { x.beginPath(); x.arc(px + d * (8 + p * 13), py - 4 - Math.sin(p * Math.PI) * 14, 4.5 - p * 1.5, 0, 7); x.fill() }
  })
} }

// ---- What all three share ----

const words = ({ gap, stage }: AnimationTools, y: number, size: number, places: [two: number, three: number], high: [x: number, y: number, size: number]): AnimatedPart[] => {
  const at: Places = [[places[0], undefined, 99.5 - gap], [places[1], 99.5 - gap, undefined]]
  return [
    { type: 'number', x: 234, y, size, outline: 7, warns: true, show: stage(0, 2) },
    ...sign(gap, '°', y, size, 7, at),
    // The same sign on top of it in the color of a warning, like the number.
    ...sign(gap, '°', y, size, 7, at).map((p): AnimatedPart => ({ type: 'warning', at: 'high', text: '°', x: (p as { x: number }).x, y, size, color: ['#FF5A48', '#D8442E', 'alarm'], show: p.show })),
    { type: 'warning', at: 'high', text: 'HIGH', x: high[0], y: high[1], size: high[2], color: ['#FF5A48', '#D8442E', 'alarm'], outline: 6, flash: 2 },
  ]
}
const lost = (y: number, big: number, small: number): AnimatedPart[] => [
  { type: 'nodata', text: 'COOLANT', x: C, y: y - big * 0.8, size: small, color: ['#9CC8E8', '#54708A', 'words'], outline: 5 },
  { type: 'nodata', text: 'NO DATA', x: C, y, size: big, color: ['#FF5A48', '#D04418', 'lost'], outline: 6 },
]
const RAIN: Shade = ['#9CD0F8', '#3E5C74', 'rain']
const common = {
  source: 'coolant_temp', font: 'Barlow Condensed', still: 95, gap: 1.2, range: [5, 135],
  colors: { day: palette('#0A162C', '#FFFFFF', '#FF5A48'), night: palette('#03070E', '#E0A080', '#D8442E') },
  // Red is there just before HIGH, which starts at 230 °F.
  stages: [{ name: 'Cold' }, { name: 'Normal', from: 76.5 }, { name: 'Too hot', from: 108.5 }],
} satisfies Partial<Animation>

// ---- From the side: the handle is the needle ----

const sideHandle = handle(104, 138, 16)
const side: Animation = {
  ...common, id: 'umbrella-side', name: 'Umbrella', about: 'The handle swings to the temperature. It rains when the engine is too hot.',
  tints: { ...TINTS, ...RAINY, ...LAST },
  build: (t) => {
    const { min, max, numbers } = dial(t.unit, 3.5, 7), hot = t.start(2)
    const art = t.picture(`side ${hot}`, () => ({ w: 456, h: 262, frames: 1, scale: 1, colors: canopy('cold'), keys: KEYS, draw: (x) => {
      x.translate(-12, -2)
      dome(x, 7, [C, 22], (u) => [C + u * 224, 252 - Math.abs(u) ** 2 * 14], (u) => [C + u * 212 * (1 + 0.12 * Math.abs(u)), 26 + Math.abs(u) ** 3 * 18], 24)
      for (const { n, place } of numbers) { const [px, py] = around(place * 25, 174); digits(x, n, [px, py + 6], 44, n >= hot ? K.high : K.ink, K.edge) }
    } }))
    return [
      skies(t),
      { type: 'particles', motion: 'rain', count: 44, color: RAIN, show: t.stage(2) },
      { type: 'sprite', art, x: 12, y: 2, looks: looks(t, canopy), show: t.stage(0, 2) },
      { type: 'sprite', art: splash, x: 8, y: 0, fps: 12, show: t.stage(2) },
      ...words(t, 428, 76, [283, 300], [360, 338, 50]),
      { type: 'pointer', ...sideHandle, x: C, y: C, min, max, start: 182.5, sweep: 175, show: t.stage(0, 2) },
      ...lost(260, 72, 40),
    ]
  },
}

// ---- From above: a number in each panel ----

const aboveHandle = handle(108, 74, 14)
const P = { cold: ['#FF0000', '#800000'], normal: ['#00FF00', '#008000'], hot: ['#0000FF', '#000080'], none: ['#FFFF00', '#808000'], sky: '#FF00FF', lines: '#000000', ink: { cold: '#00FFFF', normal: '#FFFFFF', hot: '#808080' } }
const above: Animation = {
  ...common, id: 'umbrella-above', name: 'Umbrella from Above', about: 'A number in each panel, and rings of rain when the engine is too hot.',
  tints: { ...TINTS, ...LAST },
  build: (t) => {
    const { min, max, numbers } = dial(t.unit, 4.5, 9), [warm, hot] = [t.start(1), t.start(2)]
    const art = t.picture(`above ${warm} ${hot}`, () => ({ w: 480, h: 480, frames: 1, scale: 1, solid: true,
      colors: [...TONES.flatMap((k) => PANEL[k].slice(0, 2)), ['#1E2A3E', '#0C1016', 'sky'], ['#162338', '#080C12', 'sky'], ['#0A162C', '#03070E', 'sky'], LINES, ...TONES.map((k) => PANEL[k][2])],
      keys: [...P.cold, ...P.normal, ...P.hot, ...P.none, P.sky, P.lines, P.ink.cold, P.ink.normal, P.ink.hot],
      draw: (x) => {
        x.fillStyle = P.sky
        x.fillRect(0, 0, 480, 480)
        x.lineJoin = 'round'
        for (let i = 0; i < 12; i++) {
          const mid = (i - 4) * 30, n = numbers[i]?.n
          const tone = n === undefined ? 'none' : n < warm ? 'cold' : n < hot ? 'normal' : 'hot'
          x.beginPath()
          x.moveTo(C, C)
          x.lineTo(...around(mid - 15, 234))
          x.quadraticCurveTo(...around(mid, 206), ...around(mid + 15, 234))
          x.closePath()
          x.fillStyle = P[tone][i % 2]
          x.fill()
          x.strokeStyle = P.lines
          x.lineWidth = 3
          x.stroke()
          if (n !== undefined && tone !== 'none') digits(x, n, around(mid, 176), 44, P.ink[tone], null)
        }
      } }))
    return [
      { type: 'base', art },
      { type: 'particles', motion: 'ripple', count: 10, color: RAIN, show: t.stage(2) },
      { type: 'pointer', ...aboveHandle, x: C, y: C, min, max, start: 135, sweep: 270, show: t.stage(0, 2) },
      ...words(t, 392, 84, [289, 308], [C, 448, 42]),
      ...lost(404, 52, 30),
    ]
  },
}

// ---- The whole umbrella turns, and uncovers the numbers ----

const W = { x: 172, y: 238 }
const turningArt: Art = { w: 344, h: 354, frames: 1, scale: 1, keys: [K.a, K.b, K.lines, K.tip, K.ink], colors: turningColors('cold'), draw: (x) => {
  x.translate(W.x, W.y)
  shaft(x, 110, 108, 15, { lines: K.lines, shaft: K.tip, hook: K.ink })
  dome(x, 5, [0, -222], (u) => [u * 164, -98 + u * u * 2], (u) => [u * 138 * (1 + 0.22 * Math.abs(u)), -214 + Math.abs(u) * 8], 20)
} }
function turningColors(t: Tone): Shade[] { return [PANEL[t][0], PANEL[t][1], LINES, SHAFT, ['#C07A34', '#70461E', 'hook']] }
const NUMBERS = [K.ink, K.edge, K.high]
const numberColors = (t: Tone): Shade[] => { const c = canopy(t); return [c[4], c[5], c[6]] }
const turning: Animation = {
  ...common, id: 'umbrella-turning', name: 'Turning Umbrella', about: 'The whole umbrella tilts with the temperature, and uncovers the numbers below it.',
  tints: { ...TINTS, ...RAINY, ...LAST },
  build: (t) => {
    const { min, max, numbers } = dial(t.unit, 4, 9), hot = t.start(2)
    const art = t.picture(`numbers ${hot}`, () => ({ w: 380, h: 246, frames: 1, scale: 1, colors: numberColors('cold'), keys: NUMBERS, draw: (x) => {
      x.translate(-50, -56)
      for (const { n, place } of numbers) digits(x, n, around(place * 25, 156), 48, n >= hot ? K.high : K.ink, K.edge)
    } }))
    return [
      skies(t),
      { type: 'particles', motion: 'rain', count: 48, color: RAIN, show: t.stage(2) },
      ...words(t, 428, 76, [283, 300], [110, 196, 54]),
      { type: 'pointer', art: turningArt, pivot: W, looks: looks(t, turningColors), x: C, y: C, min, max, start: 170, sweep: 200, reveal: { art, x: 50, y: 56, looks: looks(t, numberColors) }, show: t.stage(0, 2) },
      ...lost(260, 72, 40),
    ]
  },
}

export const UMBRELLAS: Animation[] = [side, above, turning]
