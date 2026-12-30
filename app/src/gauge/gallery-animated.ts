// The animated faces. The types and rules are in animation.ts.
//
// Pictures have hard edges, so colors halfway between two others are listed to
// soften them, and moving shapes repeat exactly after their last frame.
import type { AnimatedPart, Animation, Art, Shade } from './animation.ts'
import type { Palette } from './scene.ts'

type Ctx = CanvasRenderingContext2D
const palette = (face: string, number: string, warn: string): Palette => ({ face, marks: '#FFFFFF', live: '#FF7A00', number, warn })
/** Steady made-up numbers from 0 to 1. */
const R = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v) }

const TURN = Math.PI * 2
/** A sign right behind the number, at one place for each count of digits. The places change one gap below the value
    where the number gets another digit, so a sign can be a little far from the number but never on it. */
const sign = (gap: number, text: string, y: number, size: number, outline: number, places: [x: number, from: number | undefined, to: number | undefined][]): AnimatedPart[] =>
  places.map(([x, from, to]) => ({ type: 'label', text, x, y, size, color: 'number', outline,
    show: { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), gap } }))

// ---- Coolant temperature ----

function flake(x: Ctx, cx: number, cy: number, r: number, turn: number, color: string, melt: number, more: number) {
  x.translate(cx, cy)
  x.rotate(turn)
  x.strokeStyle = color
  x.lineCap = 'round'
  x.lineWidth = 13 + melt * 10 + more
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3)
    x.beginPath()
    x.moveTo(0, 0)
    x.lineTo(r, 0)
    for (const [p, l] of [[0.45, 0.3], [0.72, 0.24]]) {
      const q = l * (1 - melt * 0.8)
      for (const side of [1, -1]) { x.moveTo(r * p, 0); x.lineTo(r * (p + q * 0.6), r * q * side) }
    }
    x.stroke()
  }
}
/** One flame. `p` goes from 0 to a full turn over the animation, so it loops without a jump. */
function tongue(x: Ctx, cx: number, y0: number, w: number, h: number, p: number, s: number) {
  const left: [number, number][] = [], right: [number, number][] = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    const half = Math.max(0, w * Math.sin(Math.PI * (u * 0.93 + 0.07) ** 0.55) * (1 - u * 0.25) + w * 0.06 * Math.sin(u * 9 + s - p * 2) * u)
    const sway = (Math.sin(u * 3.5 + s - p) * 0.22 + Math.sin(u * 6 + s * 2 - p * 2) * 0.1) * w * u * 1.6
    left.push([cx + sway - half, y0 - h * u])
    right.push([cx + sway + half, y0 - h * u])
  }
  x.beginPath()
  for (const q of [...left, ...right.reverse()]) x.lineTo(...q)
  x.closePath()
}
function fire(x: Ctx, cx: number, y: number, s: number, p: number, edge = 0) {
  for (const [c, k] of [['#E8260C', 1], ['#FF7A00', 0.74], ['#FFC81E', 0.5], ['#FFF3B0', 0.26]] as const) {
    const shape = (draw: () => void) => {
      if (edge && k === 1) { x.strokeStyle = '#741306'; x.lineWidth = edge; x.lineJoin = 'round'; draw(); x.stroke() }
    }
    const shapes = [
      () => tongue(x, cx - 58 * s, y, 50 * s * k, (150 + 18 * Math.sin(p)) * s * k, p, 1),
      () => tongue(x, cx + 58 * s, y, 50 * s * k, (165 + 18 * Math.sin(p + 2)) * s * k, p, 3),
      () => tongue(x, cx, y, 78 * s * k, (262 + 14 * Math.sin(p * 2)) * s * k, p, 5),
      () => { x.beginPath(); x.ellipse(cx, y - 2 * s, 100 * s * k, 34 * s * k, 0, 0, 7) },
    ]
    shapes.forEach(shape)
    x.fillStyle = c
    for (const draw of shapes) { draw(); x.fill() }
  }
}
const FIRE: Shade[] = [['#741306', '#3C0A02', 'outer'], ['#E8260C', '#8A1808', 'outer'], ['#F45006', '#953104', ['outer', 'middle']], ['#FF7A00', '#A04A00', 'middle'], ['#FFA10F', '#A46308', ['middle', 'inner']], ['#FFC81E', '#A87C10', 'inner'], ['#FFDE67', '#A8883C', ['inner', 'core']], ['#FFF3B0', '#A89468', 'core']]
const flat = (day: string, night: string, tint: string): Art => ({ w: 480, h: 480, frames: 1, scale: 1, solid: true, colors: [[day, night, tint]], draw: (x) => { x.fillStyle = day; x.fillRect(0, 0, 480, 480) } })

const cold = flat('#041A3A', '#020C1C', 'sky')
const snowflake: Art = { w: 120, h: 120, frames: 12, scale: 2, colors: [['#5E829D', '#2E4460', 'snow'], ['#BEE8FF', '#5A7A98', 'snow']], draw: (x, f) => {
  for (const [c, more] of [['#5E829D', 3], ['#BEE8FF', 0]] as const) { x.save(); flake(x, 120, 120, 104, (f * Math.PI) / 36, c, 0, more); x.restore() }
} }
const MELT = 10
const melting: Art = { w: 120, h: 160, frames: MELT, scale: 2,
  colors: [['#24506C', '#122838', 'water'], ['#BEE8FF', '#5A7A98', 'snow'], ['#A0D8FF', '#4C7090', 'snow'], ['#82CCFF', '#406688', ['snow', 'water']], ['#64BCFF', '#345C80', 'water'], ['#58B4FF', '#2C5478', 'water']],
  draw: (x, f) => {
    const m = (f + 0.5) / MELT
    for (const more of [3, 0]) {
      x.save()
      flake(x, 120, 120, 104 * (0.2 + 0.8 * (1 - m * m)), m * 1.5, more ? '#24506C' : `rgb(${190 - 120 * m},${232 - 72 * m},255)`, m, more)
      x.restore()
    }
    for (let i = 0; i < 4; i++) {
      const cx = 70 + i * 34, y = 196 + ((i * 37 + f * 43) % 90)
      const drop = () => { x.beginPath(); x.moveTo(cx, y - 19); x.lineTo(cx + 8, y - 2); x.arc(cx, y, 8.5, -0.2, Math.PI + 0.2); x.closePath() }
      drop(); x.strokeStyle = '#24506C'; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke()
      drop(); x.fillStyle = '#58B4FF'; x.fill()
    }
  } }
const flame: Art = { w: 80, h: 100, frames: 10, scale: 1, colors: FIRE, draw: (x, f) => fire(x, 40, 90, 0.33, (f / 10) * TURN, 1.5) }
const campfire: Art = { w: 120, h: 142, frames: 12, scale: 2, colors: FIRE, draw: (x, f) => fire(x, 120, 262, 0.9, (f / 12) * TURN, 3) }
/** Covers the whole screen, so it needs no backdrop. */
const blaze: Art = { w: 240, h: 240, frames: 8, scale: 2, solid: true, colors: [['#460600', '#200200', 'heat'], ['#7F0D00', '#420600', ['heat', 'outer']], ['#B81400', '#640A00', 'outer'], ...FIRE.slice(1), ['#FF5A00', '#983400', ['outer', 'middle']]], draw: (x, f) => {
  const p = (f / 8) * TURN
  x.fillStyle = '#460600'; x.fillRect(0, 0, 480, 480)
  for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#B81400' : '#E8260C'; tongue(x, i * 60, 500, 62, 260 + R(i, 6) * 190, p, i * 1.7); x.fill() }
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#FF5A00' : '#FF7A00'; tongue(x, 30 + i * 60, 500, 44, 150 + R(i, 8) * 150, p, i * 2.3); x.fill() }
  fire(x, 240, 338, 1.3, p)
} }

const thaw: Animation = {
  id: 'thaw', name: 'Snow to Fire', about: 'A snowflake melts into a campfire as the engine warms up, and the screen burns when it is too hot.',
  source: 'coolant_temp', font: 'Barlow Condensed', still: 95, gap: 1.2, range: [5, 135],
  colors: { day: palette('#000000', '#FFFFFF', '#FF3B30'), night: palette('#000000', '#E0A080', '#FF5A1E') },
  tints: {
    snow: { name: 'Snowflake', day: '#BEE8FF', night: '#5A7A98' }, sky: { name: 'Cold background', day: '#041A3A', night: '#020C1C' }, water: { name: 'Water drops', day: '#58B4FF', night: '#2C5478' },
    outer: { name: 'Flame, outside', day: '#E8260C', night: '#8A1808' }, middle: { name: 'Flame, middle', day: '#FF7A00', night: '#A04A00' }, inner: { name: 'Flame, inside', day: '#FFC81E', night: '#A87C10' },
    core: { name: 'Flame, center', day: '#FFF3B0', night: '#A89468' }, heat: { name: 'Hot background', day: '#460600', night: '#200200' },
    words: { name: 'Words', day: '#9CC8E8', night: '#54708A' }, alarm: { name: 'HIGH', day: '#FFFFFF', night: '#FFD0C0' }, lost: { name: 'NO DATA', day: '#FF3B30', night: '#D04418' }, outline: { name: 'Outline', day: '#000000', night: '#000000' },
  },
  // The fire is there just before HIGH, which starts at 230 °F, so READY never shows with it.
  stages: [{ name: 'Cold' }, { name: 'Melting', from: 41 }, { name: 'Small flame', from: 77 }, { name: 'Ready', from: 86 }, { name: 'Too hot', from: 108.5 }],
  build: ({ stage, start, gap }) => [
    { type: 'backdrop', art: cold, show: stage(0) },
    { type: 'particles', motion: 'fall', count: 16, color: ['#BFE6FF', '#5A7A98', 'snow'], show: stage(0) },
    { type: 'sprite', art: snowflake, x: 120, y: 70, fps: 6, show: stage(0) },
    { type: 'sprite', art: melting, x: 120, y: 70, through: { from: start(1), to: start(2) }, show: stage(1) },
    { type: 'sprite', art: flame, x: 200, y: 226, fps: 10, show: stage(2) },
    { type: 'sprite', art: campfire, x: 120, y: 50, fps: 12, show: stage(3) },
    { type: 'sprite', art: blaze, x: 0, y: 0, fps: 10, show: stage(4) },
    { type: 'particles', motion: 'burst', count: 24, color: ['#FFC81E', '#A87C10', 'inner'], show: stage(4) },
    { type: 'number', x: 234, y: 392, size: 112, outline: 10, show: stage(0, 4) },
    ...sign(gap, '°', 392, 112, 10, [[306, undefined, 99.5 - gap], [332, 99.5 - gap, undefined]]),
    { type: 'label', text: 'COLD', x: 240, y: 452, size: 28, color: ['#9CC8E8', '#54708A', 'words'], show: stage(0) },
    { type: 'label', text: 'WARMING UP', x: 240, y: 452, size: 28, color: ['#9CC8E8', '#54708A', 'words'], show: stage(1, 2) },
    { type: 'label', text: 'READY', x: 240, y: 452, size: 28, color: ['#FFC81E', '#A87C10', 'inner'], show: stage(3) },
    { type: 'warning', at: 'high', text: 'HIGH', x: 240, y: 64, size: 64, color: ['#FFFFFF', '#FFD0C0', 'alarm'], outline: 8, flash: 2 },
    { type: 'nodata', text: 'COOLANT', x: 240, y: 180, size: 40, color: ['#9CC8E8', '#54708A', 'words'] },
    { type: 'nodata', text: 'NO DATA', x: 240, y: 240, size: 72, color: ['#FF3B30', '#D04418', 'lost'] },
  ],
}

// ---- Fuel level ----

/** The dark edge that keeps the runner clear of the sand. */
const INK = '#2A1014'
function limb(x: Ctx, px: number, py: number, a: number, b: number, l1: number, l2: number, w: number, c: string, ink = false): [number, number] {
  const kx = px + Math.sin(a) * l1, ky = py + Math.cos(a) * l1, ex = kx + Math.sin(b) * l2, ey = ky + Math.cos(b) * l2
  x.strokeStyle = ink ? INK : c
  x.lineWidth = ink ? w + 5 : w
  x.lineCap = x.lineJoin = 'round'
  x.beginPath()
  x.moveTo(px, py)
  x.lineTo(kx, ky)
  x.lineTo(ex, ey)
  x.stroke()
  return [ex, ey]
}
function runner(x: Ctx, px: number, py: number, p: number, ink: boolean) {
  const more = ink ? 5 : 0, tint = (c: string) => (ink ? INK : c)
  const hip = py - 54 - Math.abs(Math.sin(p)) * 6, sx = px + 9, sy = hip - 40
  const leg = (q: number, c: string) => {
    const a = Math.sin(q) * 0.95, [ex, ey] = limb(x, px, hip, a, a - 0.25 - Math.max(0, Math.cos(q)) * 1.3, 27, 28, 11, c, ink)
    x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex + 9, ey); x.strokeStyle = tint('#F4F4F0'); x.stroke()
  }
  limb(x, sx, sy, Math.sin(p), Math.sin(p) + 1.3, 19, 18, 8, '#A8683C', ink)
  leg(p + Math.PI, '#1D2C54')
  x.strokeStyle = tint('#F4F4F0'); x.lineWidth = 20 + more; x.lineCap = 'round'
  x.beginPath(); x.moveTo(px, hip - 6); x.lineTo(sx, sy + 4); x.stroke()
  leg(p, '#2C4380')
  x.fillStyle = tint('#C98A5A'); x.beginPath(); x.arc(sx + 7, sy - 20, 13 + more / 2, 0, 7); x.fill()
  x.fillStyle = tint('#3A2010'); x.beginPath(); x.arc(sx + 4, sy - 24, 13 + more / 2, 2.6, 6.1); x.fill()
  const swing = Math.sin(p + Math.PI) * 0.45, hand = limb(x, sx, sy + 3, swing, swing + 0.2, 20, 18, 8, '#C98A5A', ink)
  x.translate(...hand)
  x.rotate(-swing * 0.6)
  if (ink) { x.fillStyle = INK; x.beginPath(); x.roundRect(-19.5, 0.5, 39, 39, 7); x.fill(); x.fillRect(-11.5, -5.5, 23, 10); return }
  x.fillStyle = '#8C0E0A'; x.fillRect(-9, -3, 18, 7)
  x.fillStyle = '#E8241A'; x.beginPath(); x.roundRect(-17, 3, 34, 34, 5); x.fill()
  x.strokeStyle = '#8C0E0A'; x.lineWidth = 3
  x.beginPath(); x.moveTo(-10, 11); x.lineTo(10, 29); x.moveTo(10, 11); x.lineTo(-10, 29); x.stroke()
  x.strokeStyle = '#FFC81E'; x.lineWidth = 6; x.beginPath(); x.moveTo(14, 4); x.lineTo(23, -6); x.stroke()
}
function car(x: Ctx, cx: number, y: number) {
  x.fillStyle = '#1E9AA8'
  x.beginPath(); x.moveTo(cx - 88, y - 14); x.lineTo(cx - 88, y - 42); x.quadraticCurveTo(cx - 86, y - 50, cx - 56, y - 52); x.lineTo(cx - 34, y - 82); x.lineTo(cx + 22, y - 82)
  x.lineTo(cx + 48, y - 52); x.quadraticCurveTo(cx + 88, y - 48, cx + 88, y - 34); x.lineTo(cx + 88, y - 14); x.closePath(); x.fill()
  x.fillStyle = '#0C3A48'
  x.beginPath(); x.moveTo(cx - 44, y - 53); x.lineTo(cx - 28, y - 74); x.lineTo(cx - 8, y - 74); x.lineTo(cx - 8, y - 53)
  x.moveTo(cx, y - 53); x.lineTo(cx, y - 74); x.lineTo(cx + 18, y - 74); x.lineTo(cx + 34, y - 53); x.fill()
  for (const w of [-52, 52]) {
    x.fillStyle = '#101014'; x.beginPath(); x.arc(cx + w, y - 14, 18, 0, 7); x.fill()
    x.fillStyle = '#C8CCD0'; x.beginPath(); x.arc(cx + w, y - 14, 8, 0, 7); x.fill()
  }
}
const desert: Art = { w: 480, h: 480, frames: 1, scale: 1, solid: true,
  colors: [['#4A1C50', '#1A0A1E', 'skyTop'], ['#8E2C50', '#34101E', 'skyTop'], ['#D4503C', '#501E16', 'horizon'], ['#F58A34', '#603412', 'horizon'], ['#FFD860', '#8A7432', 'sun'], ['#8A3428', '#34140E', 'hills'], ['#D98A48', '#4C3018', 'sand'], ['#2C5A34', '#102214', 'cactus'],
    ['#38343C', '#141216', 'road'], ['#F2E4C0', '#6A6452', 'lines'], ['#FFC81E', '#806410', 'lines'], ['#B06A34', '#3E2412', 'sand'], ['#1E9AA8', '#0E444A', 'car'], ['#0C3A48', '#04161C', 'car'], ['#101014', '#060608', 'wheels'], ['#C8CCD0', '#585A5C', 'wheels']],
  draw: (x) => {
    for (const [c, y] of [['#4A1C50', 0], ['#8E2C50', 90], ['#D4503C', 165], ['#F58A34', 225]] as const) { x.fillStyle = c; x.fillRect(0, y, 480, 480) }
    x.fillStyle = '#FFD860'; x.beginPath(); x.arc(150, 282, 44, 0, 7); x.fill()
    x.fillStyle = '#8A3428'
    x.beginPath(); x.moveTo(0, 290); x.lineTo(0, 250); x.lineTo(62, 250); x.lineTo(84, 290); x.moveTo(288, 290); x.lineTo(306, 232); x.lineTo(380, 232); x.lineTo(392, 256); x.lineTo(440, 256); x.lineTo(456, 290); x.fill()
    x.fillStyle = '#D98A48'; x.fillRect(0, 288, 480, 200)
    x.strokeStyle = '#2C5A34'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 13
    x.beginPath(); x.moveTo(236, 318); x.lineTo(236, 250); x.moveTo(236, 292); x.lineTo(214, 292); x.lineTo(214, 270); x.moveTo(236, 282); x.lineTo(257, 282); x.lineTo(257, 262); x.stroke()
    x.fillStyle = '#38343C'; x.fillRect(0, 352, 480, 76)
    x.fillStyle = '#F2E4C0'; x.fillRect(0, 354, 480, 4)
    x.fillStyle = '#FFC81E'; for (let i = 0; i < 7; i++) x.fillRect(8 + i * 76, 404, 44, 6)
    x.fillStyle = '#B06A34'; x.fillRect(0, 428, 480, 60)
    car(x, 352, 368)
  } }
const running: Art = { w: 110, h: 144, frames: 8, scale: 1,
  colors: [[INK, '#0A0406', 'hair'], ['#A8683C', '#523420', 'skin'], ['#C98A5A', '#6A4A34', 'skin'], ['#F4F4F0', '#74746E', 'shirt'], ['#1D2C54', '#0C1226', 'pants'], ['#2C4380', '#141E3A', 'pants'], ['#3A2010', '#1A0E06', 'hair'], ['#8C0E0A', '#420604', 'can'], ['#E8241A', '#6E100C', 'can'], ['#FFC81E', '#806410', 'can'], ['#F0CC98', '#64503A', 'sand'], ['#BDEBFF', '#50707C', 'sweat']],
  draw: (x, f) => {
    // Dust and sweat, left behind.
    x.fillStyle = '#F0CC98'
    for (let i = 0; i < 3; i++) { const d = (f / 8 + i / 3) % 1; x.beginPath(); x.arc(36 - d * 26, 138 - d * 12, 3 + d * 5, 0, 7); x.fill() }
    x.fillStyle = '#BDEBFF'
    for (let i = 0; i < 2; i++) { const d = (f / 8 + i / 2) % 1; x.beginPath(); x.arc(46 - d * 24, 18 - d * 8 + d * d * 26, 3, 0, 7); x.fill() }
    for (const ink of [true, false]) { x.save(); runner(x, 50, 140, (f * Math.PI) / 4, ink); x.restore() }
  } }
const blinkers: Art = { w: 190, h: 28, frames: 2, scale: 1, colors: [['#E08820', '#7A480E', 'lights'], ['#FFE070', '#A08C44', 'lights'], ['#7A3A08', '#341804', 'lights']], draw: (x, f) => {
  for (const w of [0, 164]) {
    if (!f) { x.fillStyle = '#E08820'; x.beginPath(); x.arc(w + 13, 14, 12, 0, 7); x.fill() }
    x.fillStyle = f ? '#7A3A08' : '#FFE070'
    x.fillRect(w + 10, 8, 7, 12)
  }
} }

const tank: Animation = {
  id: 'tank', name: 'Fuel Tank', about: 'The screen is the tank. Nearly empty, someone has a long walk ahead.',
  source: 'fuel_level', font: 'Barlow Condensed', still: 62, gap: 0.5, range: [0, 100],
  colors: { day: palette('#0A0A0C', '#FFFFFF', '#FF3B30'), night: palette('#0A0A0C', '#E0A080', '#FF5A1E') },
  tints: {
    liquid: { name: 'Fuel', day: '#F09A10', night: '#8A5004' }, low: { name: 'Fuel when low', day: '#D42A1C', night: '#8A1008' }, alarm: { name: 'LOW and EMPTY', day: '#FFFFFF', night: '#FFD0C0' },
    lost: { name: 'NO DATA', day: '#FF3B30', night: '#D04418' }, outline: { name: 'Outline', day: '#000000', night: '#000000' },
    skyTop: { name: 'Sky, top', day: '#4A1C50', night: '#1A0A1E' }, horizon: { name: 'Sky, horizon', day: '#F58A34', night: '#603412' }, sun: { name: 'Sun', day: '#FFD860', night: '#8A7432' }, hills: { name: 'Hills', day: '#8A3428', night: '#34140E' },
    sand: { name: 'Sand', day: '#D98A48', night: '#4C3018' }, cactus: { name: 'Cactus', day: '#2C5A34', night: '#102214' }, road: { name: 'Road', day: '#38343C', night: '#141216' }, lines: { name: 'Road lines', day: '#FFC81E', night: '#806410' },
    car: { name: 'Car', day: '#1E9AA8', night: '#0E444A' }, wheels: { name: 'Wheels', day: '#101014', night: '#060608' }, lights: { name: 'Hazard lights', day: '#E08820', night: '#7A480E' },
    skin: { name: 'Skin', day: '#C98A5A', night: '#6A4A34' }, hair: { name: 'Hair', day: '#3A2010', night: '#1A0E06' }, shirt: { name: 'Shirt', day: '#F4F4F0', night: '#74746E' }, pants: { name: 'Pants', day: '#2C4380', night: '#141E3A' }, can: { name: 'Gas can', day: '#E8241A', night: '#6E100C' }, sweat: { name: 'Sweat', day: '#BDEBFF', night: '#50707C' },
  },
  // 10.5, so that the desert is there whenever the number says 10.
  stages: [{ name: 'Out of gas' }, { name: 'Tank', from: 10.5 }],
  build: ({ stage, start, gap }) => [
    { type: 'backdrop', art: desert, show: stage(0) },
    { type: 'fill', top: 10, bottom: 470, wave: 9, bubbles: 14, color: ['#F09A10', '#8A5004', 'liquid'], warn: ['#D42A1C', '#8A1008', 'low'], show: stage(1) },
    { type: 'sprite', art: blinkers, x: 254, y: 319, fps: 2, show: stage(0) },
    { type: 'sprite', art: running, x: -10, y: 256, fps: 12, travel: { x: 154, y: 256, seconds: 8 }, show: stage(0) },
    { type: 'number', x: 212, y: 240, size: 170, outline: 10, show: stage(1) },
    ...sign(gap, '%', 240, 88, 8, [[282, start(1), 9.5 - gap], [324, Math.max(start(1), 9.5 - gap), 99.5 - gap], [366, 99.5 - gap, undefined]]),
    { type: 'number', x: 222, y: 100, size: 118, outline: 9, show: stage(0) },
    ...sign(gap, '%', 100, 72, 7, [[276, undefined, Math.min(9.5 - gap, start(1))], [303, 9.5 - gap, start(1)]]),
    { type: 'label', text: 'FUEL', x: 240, y: 128, size: 40, color: 'number', outline: 6, show: stage(1) },
    { type: 'warning', at: 'low', text: 'LOW', x: 240, y: 356, size: 56, color: ['#FFFFFF', '#FFD0C0', 'alarm'], outline: 7, flash: 2, show: stage(1) },
    { type: 'label', text: 'LOW', x: 240, y: 184, size: 44, color: ['#FFFFFF', '#FFD0C0', 'alarm'], outline: 6, flash: 2, show: { from: 0.5, to: start(1), gap } },
    { type: 'label', text: 'EMPTY', x: 240, y: 184, size: 44, color: ['#FFFFFF', '#FFD0C0', 'alarm'], outline: 6, flash: 2, show: { to: 0.5, gap } },
    { type: 'nodata', text: 'FUEL', x: 240, y: 180, size: 40, color: ['#F0B050', '#8A5A1C', 'liquid'] },
    { type: 'nodata', text: 'NO DATA', x: 240, y: 240, size: 72, color: ['#FF3B30', '#D04418', 'lost'] },
  ],
}

export const ANIMATIONS: Animation[] = [thaw, tank]
export const getAnimation = (id: string): Animation | undefined => ANIMATIONS.find((a) => a.id === id)
