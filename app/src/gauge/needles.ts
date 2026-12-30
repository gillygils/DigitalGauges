// Needles in other shapes than the plain one. They are drawing code, pointing
// up, with the turning point at 0,0 and the tip about 170 pixels above it.
// Every shape takes the needle color of the face for its main part.
import type { Art, Pair } from './animation.ts'
import { shadeOf } from './color.ts'

type Ctx = CanvasRenderingContext2D
/** `own` is the picture in the scene's `needlePicture`. */
export type NeedleId = 'plain' | 'umbrella' | 'bottle' | 'wrench' | 'bolt' | 'own'
interface NeedleShape {
  id: NeedleId
  name: string
  /** How far it reaches from the turning point: left and right, up, and down. */
  box: [side: number, up: number, down: number]
  /** The first is the main color. Those marked `true` are shades of it, and the rest never change. */
  colors: [color: string, follows?: boolean][]
  draw: (x: Ctx) => void
}
/** The length the shapes are drawn at. */
const LENGTH = 170
const INK = '#0A0E16'

const path = (x: Ctx, fill: string, edge: string, width: number) => {
  x.lineJoin = 'round'
  x.lineWidth = width
  x.strokeStyle = edge
  x.stroke()
  x.fillStyle = fill
  x.fill()
}

export const SHAPES: NeedleShape[] = [
  { id: 'umbrella', name: 'Umbrella', box: [66, 176, 68], colors: [['#E23A2C'], [INK], ['#D9DEE4'], ['#C07A34']], draw: (x) => {
    x.scale(0.62, 0.62)
    x.lineCap = 'round'
    for (const [c, w] of [[INK, 17], ['#D9DEE4', 9]] as const) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(0, -150); x.lineTo(0, 60); x.stroke() }
    for (const [c, w] of [[INK, 23], ['#C07A34', 15]] as const) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(0, 52); x.lineTo(0, 81); x.arc(15, 81, 15, Math.PI, 0, true); x.lineTo(30, 74); x.stroke() }
    x.translate(0, -10)
    x.beginPath()
    x.moveTo(0, -262)
    x.bezierCurveTo(60, -258, 92, -210, 96, -160)
    for (const q of [64, 32, 0, -32, -64, -96]) x.quadraticCurveTo(q + 16, -178, q, -160)
    x.bezierCurveTo(-92, -210, -60, -258, 0, -262)
    path(x, '#E23A2C', INK, 9)
  } },
  { id: 'bottle', name: 'Bottle', box: [31, 178, 42], colors: [['#2F9E62'], ['#D8FFE8', true], ['#F2E6C8'], ['#FFC81E']], draw: (x) => {
    x.beginPath()
    x.moveTo(-9, -164); x.lineTo(9, -164); x.lineTo(10, -122); x.bezierCurveTo(12, -96, 25, -90, 25, -66); x.lineTo(25, 28); x.quadraticCurveTo(25, 38, 14, 38)
    x.lineTo(-14, 38); x.quadraticCurveTo(-25, 38, -25, 28); x.lineTo(-25, -66); x.bezierCurveTo(-25, -90, -12, -96, -10, -122); x.closePath()
    path(x, '#2F9E62', '#D8FFE8', 7)
    x.fillStyle = '#F2E6C8'; x.fillRect(-25, -54, 50, 46)
    x.fillStyle = '#2F9E62'; x.fillRect(-25, -36, 50, 10)
    x.fillStyle = '#FFC81E'; x.fillRect(-12, -175, 24, 13)
  } },
  { id: 'wrench', name: 'Wrench', box: [32, 174, 68], colors: [['#C8D0D8'], [INK]], draw: (x) => {
    x.beginPath()
    x.moveTo(-9, 28); x.lineTo(-9, -112); x.bezierCurveTo(-30, -122, -32, -150, -14, -168); x.lineTo(-14, -140); x.lineTo(0, -130); x.lineTo(14, -140); x.lineTo(14, -168)
    x.bezierCurveTo(32, -150, 30, -122, 9, -112); x.lineTo(9, 28); x.arc(0, 44, 18, -1, Math.PI + 1); x.closePath()
    path(x, '#C8D0D8', INK, 6)
    x.fillStyle = INK; x.beginPath(); x.arc(0, 44, 9, 0, 7); x.fill()
  } },
  { id: 'bolt', name: 'Lightning', box: [32, 178, 50], colors: [['#FFD21E'], [INK]], draw: (x) => {
    x.beginPath()
    x.moveTo(6, -170); x.lineTo(-24, -60); x.lineTo(-2, -64); x.lineTo(-14, 44); x.lineTo(26, -90); x.lineTo(4, -86); x.closePath()
    path(x, '#FFD21E', INK, 7)
  } },
]
export const NEEDLES: { id: NeedleId; name: string }[] = [{ id: 'plain', name: 'Plain' }, ...SHAPES]
export const isNeedle = (v: unknown): boolean => v === undefined || v === 'own' || NEEDLES.some((n) => n.id === v)

const drawn = new Map<string, { art: Art; pivot: { x: number; y: number } }>()

/** A shape's picture at a length, in its own colors. */
export function needleArt(id: NeedleId, length: number): { art: Art; pivot: { x: number; y: number } } {
  const key = `${id} ${length}`
  const old = drawn.get(key)
  if (old) return old
  const s = SHAPES.find((n) => n.id === id)!
  const k = length / LENGTH
  const [side, up, down] = s.box.map((v) => Math.ceil(v * k) + 1)
  const art: Art = { w: side * 2, h: up + down, frames: 1, scale: 1, colors: s.colors.map(([c]) => [c, c]),
    draw: (x) => { x.translate(side, up); x.scale(k, k); s.draw(x) } }
  // Dragging the length makes many. Old ones can be drawn again.
  if (drawn.size > 60) drawn.clear()
  const out = { art, pivot: { x: side, y: up } }
  drawn.set(key, out)
  return out
}

/** The same picture with another main color. */
export function paintNeedle(id: NeedleId, art: Art, [day, night]: Pair): Art {
  const { colors } = SHAPES.find((n) => n.id === id)!
  const main = colors[0][0]
  return { ...art, base: art.base ?? art, colors: colors.map(([c, follows], i): Pair => {
    // At night the parts that keep their color are dimmed with the rest.
    const dim = shadeOf(c, '#FFFFFF', '#A09080')
    return i === 0 ? [day, night] : follows ? [shadeOf(c, main, day), shadeOf(c, main, night)] : [c, c === INK ? c : dim]
  }) }
}
