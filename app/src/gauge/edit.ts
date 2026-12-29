// Selecting, moving, resizing and adding parts. No interface code.
import { getFont, textWidth, wordsFont, type FontId } from './fonts.ts'
import { LIMITS, type Item, type ItemOf, type ItemType } from './items.ts'
import { C, SIZE, START, SWEEP, barInner, polar, sceneItems, valueToAngle, widest, wordsText, type Layout, type Point } from './layout.ts'
import { activeReadings, defaultReading, type Custom, type Reading, type Scene } from './scene.ts'
import { SOURCES, getSource, nameInText } from './sources.ts'

export interface Box { x: number; y: number; w: number; h: number }

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v))
const round1 = (v: number) => Math.round(v * 10) / 10

/** Copies the scene on screen into parts that can be placed freely. */
export const unlock = (scene: Scene): Custom => structuredClone({ readings: activeReadings(scene), items: sceneItems(scene) })

export const emptyFace = (): Custom => ({ readings: [defaultReading('boost')], items: [] })

const wordsBox = (text: string, size: number, id: FontId): [number, number] => {
  const f = getFont(wordsFont(id))
  return [Math.max(1, [...text].length) * size * f.capital, size * f.height]
}

/** The space a part takes at its widest. */
export function itemBox(it: Item, readings: Reading[], items: Item[]): Box {
  const { x, y } = it
  if (it.type === 'dial' || it.type === 'bar') return { x, y, w: it.r * 2, h: it.r * 2 }
  if (it.type === 'line') {
    const a = (it.angle * Math.PI) / 180
    return { x, y, w: Math.abs(Math.cos(a)) * it.length + it.width, h: Math.abs(Math.sin(a)) * it.length + it.width }
  }
  if (it.type === 'number') {
    const s = { ...readings[it.reading], font: it.font }
    return { x, y, w: textWidth(widest(s), it.size, it.font), h: it.size * getFont(it.font).height }
  }
  if (it.type === 'words') {
    const [w, h] = wordsBox(wordsText(it, readings, items), it.size, it.font)
    return { x, y, w, h }
  }
  const [w, h] = wordsBox('HIGH', it.size, it.font)
  const [lw, lh] = it.lost ? wordsBox(it.lost, it.lostSize, it.font) : [0, 0]
  return { x, y, w: Math.max(w, lw), h: Math.max(h, lh) }
}

const toSegment = (px: number, py: number, [ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax, dy = by - ay
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), [0, 1])
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

/** Distance from a point to a part, and 0 on it. Dials and bars are only hit on their ring. */
function distance(px: number, py: number, it: Item, readings: Reading[], items: Item[]): number {
  if (it.type === 'line') return Math.max(0, toSegment(px, py, polar(it.angle, it.length / 2, [it.x, it.y]), polar(it.angle + 180, it.length / 2, [it.x, it.y])) - it.width / 2)
  const from = Math.hypot(px - it.x, py - it.y)
  if (it.type === 'dial') return Math.min(Math.max(0, from - it.r, it.r * 0.62 - from), it.needle ? Math.max(0, from - it.r * 0.12) : Infinity)
  if (it.type === 'bar') {
    const [start, sweep] = it.sweep < 0 ? [it.start + it.sweep, -it.sweep] : [it.start, it.sweep]
    const inner = barInner(it)
    const angle = (Math.atan2(py - it.y, px - it.x) * 180) / Math.PI
    if ((((angle - start) % 360) + 360) % 360 <= sweep) return Math.max(0, from - it.r, inner - from)
    return Math.min(...[start, start + sweep].map((a) => toSegment(px, py, polar(a, inner, [it.x, it.y]), polar(a, it.r, [it.x, it.y]))))
  }
  const b = itemBox(it, readings, items)
  return Math.hypot(Math.max(0, Math.abs(px - b.x) - b.w / 2), Math.max(0, Math.abs(py - b.y) - b.h / 2))
}

const LAYER: Record<ItemType, number> = { number: 0, words: 0, alert: 0, line: 1, bar: 2, dial: 3 }

/** Ids of the parts at a point, best match first. `slop` makes small parts easy to touch. */
export function partsAt(px: number, py: number, { readings, items }: Custom, slop: number): number[] {
  const area = (it: Item) => { const b = itemBox(it, readings, items); return b.w * b.h }
  return items.map((it, i) => ({ it, i, d: distance(px, py, it, readings, items) })).filter((h) => h.d <= slop)
    .sort((a, b) => a.d - b.d || LAYER[a.it.type] - LAYER[b.it.type] || area(a.it) - area(b.it) || b.i - a.i).map((h) => h.it.id)
}

/** Moves a part, pulling it onto the screen's middle or in line with another part. */
export function snapMove(it: Item, x: number, y: number, items: Item[], reach: number): { x: number; y: number; lineX: number | null; lineY: number | null } {
  const pull = (v: number, axis: 'x' | 'y') => {
    const spots = [C, ...items.filter((o) => o.id !== it.id).map((o) => o[axis])]
    const near = spots.filter((s) => Math.abs(s - v) <= reach).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]
    return near === undefined ? [Math.round(clamp(v, [0, SIZE])), null] as const : [near, near] as const
  }
  const [nx, lineX] = pull(x, 'x')
  const [ny, lineY] = pull(y, 'y')
  return { x: nx, y: ny, lineX, lineY }
}

/** The one size that dragging the handle changes. */
export const sizeOf = (it: Item): number => (it.type === 'dial' || it.type === 'bar' ? it.r : it.type === 'line' ? it.length : it.size)
export const sizeLimits = (it: Item): readonly [number, number] =>
  LIMITS[it.type === 'dial' || it.type === 'bar' ? 'r' : it.type === 'line' ? 'length' : 'size']

/** Changes the size, and everything that belongs to it in proportion. */
export function resize(it: Item, size: number): Item {
  const v = round1(clamp(size, sizeLimits(it)))
  const scale = v / sizeOf(it)
  if (it.type === 'dial') return { ...it, r: v, labelSize: round1(clamp(it.labelSize * scale, LIMITS.labelSize)),
    needle: it.needle && round1(clamp(it.needle * scale, [10, LIMITS.needle[1]])) }
  if (it.type === 'bar') return { ...it, r: v }
  if (it.type === 'line') return { ...it, length: v }
  if (it.type === 'alert') return { ...it, size: v, lostSize: round1(clamp(it.lostSize * scale, LIMITS.lostSize)) }
  return { ...it, size: v }
}

/** Where the resize handle sits. It stays on the screen and off the part itself. */
export function handleAt(it: Item, box: Box): Point {
  const keep = ([x, y]: Point): Point => [clamp(x, [14, SIZE - 14]), clamp(y, [14, SIZE - 14])]
  if (it.type === 'dial') return keep(polar(45, it.r, [it.x, it.y]))
  if (it.type === 'bar') return keep(polar(it.start + it.sweep / 2, it.r, [it.x, it.y]))
  if (it.type === 'line') return keep(polar(it.angle, it.length / 2, [it.x, it.y]))
  return keep([box.x + box.w / 2 + 16, box.y + box.h / 2 + 16])
}

const NAMES: Record<ItemType, string> = { dial: 'Dial', bar: 'Bar', number: 'Number', words: 'Words', alert: 'Warning word', line: 'Line' }

export function itemName(it: Item, { readings, items }: Custom): string {
  if (it.type === 'line') return 'Line'
  if (it.type === 'words') return `Words: ${wordsText(it, readings, items) || 'empty'}`
  return `${NAMES[it.type]}: ${getSource(readings[it.reading].source).name}`
}

/** Names for a list, numbered where two parts would read the same. */
export function itemNames(face: Custom): { id: number; name: string }[] {
  const names = face.items.map((it) => itemName(it, face))
  return names.map((n, i) => ({ id: face.items[i].id, name: names.indexOf(n) === names.lastIndexOf(n) ? n
    : `${n} ${names.slice(0, i + 1).filter((o) => o === n).length}` }))
}

const nextId = (items: Item[]) => Math.max(0, ...items.map((i) => i.id)) + 1

/** Puts a part on the face, moved down a little if one is already there. */
function place(face: Custom, it: Item): Custom {
  const taken = (y: number) => face.items.some((o) => o.type === it.type && o.x === it.x && o.y === y)
  let { y } = it
  if (it.type !== 'dial' && it.type !== 'bar') while (taken(y) && y + 40 <= SIZE - 40) y += 40
  return { ...face, items: [...face.items, { ...it, y, id: nextId(face.items) } as Item] }
}

export function addItem(face: Custom, type: ItemType, reading: number, font: FontId): Custom {
  const base = { id: 0, x: C, y: C, reading, own: null }
  const s = face.readings[reading]
  const labels = Math.floor((s.max - s.min) / s.step + 1e-6)
  const make: Record<ItemType, () => Item> = {
    dial: () => ({ ...base, type, font, r: 180, start: START, sweep: SWEEP, needle: 150, marks: true, zones: true, minor: 5,
      labelEvery: Math.max(1, Math.ceil(labels / 9)), labelSize: 28 }) as ItemOf<'dial'>,
    bar: () => ({ ...base, type, r: 230, thick: 24, start: START, sweep: SWEEP, look: 'solid', marks: false }) as ItemOf<'bar'>,
    number: () => ({ ...base, type, font, size: 90 }) as ItemOf<'number'>,
    words: () => ({ ...base, type, font, y: 160, show: 'both', text: '', size: 32 }) as ItemOf<'words'>,
    alert: () => ({ ...base, type, font, y: 400, size: 38, lost: 'NO DATA', lostSize: 30 }) as ItemOf<'alert'>,
    line: () => ({ ...base, type, length: 300, angle: 0, width: 2 }) as ItemOf<'line'>,
  }
  return place(face, make[type]())
}

export const copyItem = (face: Custom, id: number): Custom => {
  const it = face.items.find((i) => i.id === id)!
  const y = it.y + (it.y + 40 <= SIZE - 40 ? 40 : -40)
  return { ...face, items: [...face.items, { ...structuredClone(it), y, id: nextId(face.items) }] }
}

/** Later parts are drawn on top. */
export function reorder(face: Custom, id: number, by: 1 | -1): Custom {
  const items = [...face.items]
  const i = items.findIndex((it) => it.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= items.length) return face
  ;[items[i], items[j]] = [items[j], items[i]]
  return { ...face, items }
}

/** Adds the first kind of reading that is not used yet. */
export function addReading(face: Custom): Custom {
  const id = SOURCES.find((s) => !face.readings.some((r) => r.source === s.id))?.id ?? 'boost'
  return { ...face, readings: [...face.readings, defaultReading(id)] }
}

/** Removes a reading and the parts that show it. Lines and own words stay. */
export function removeReading(face: Custom, index: number): Custom {
  const free = (it: Item) => it.type === 'line' || (it.type === 'words' && it.show === 'own')
  return {
    readings: face.readings.filter((_, i) => i !== index),
    items: face.items.filter((it) => free(it) || it.reading !== index)
      .map((it) => (it.reading > index ? { ...it, reading: it.reading - 1 } : it.reading === index ? { ...it, reading: 0 } : it)),
  }
}

/** Word sizes are estimates, so a few pixels of touching is not a problem. */
const NEAR = 4

/** Problems that only free placement can cause. */
export function placementProblems(face: Custom, layout: Layout): string[] {
  const { readings, items } = face
  const out: string[] = []
  const names = itemNames(face)
  const nameOf = (it: Item) => names.find((n) => n.id === it.id)!.name
  if (!items.length) return ['The face is empty. Add a part to begin.']
  const boxed = items.filter((it) => (it.type === 'number' || it.type === 'words' || it.type === 'alert') &&
    !(it.type === 'words' && !wordsText(it, readings, items)))
    // A warning word with no limit and no lost-sensor text never shows.
    .filter((it) => it.type !== 'alert' || it.lost || readings[it.reading].warnHigh !== null || readings[it.reading].warnLow !== null)
    .map((it) => ({ it, b: itemBox(it, readings, items) }))
  for (const it of items) {
    const b = itemBox(it, readings, items)
    const reach = it.type === 'dial' || it.type === 'bar' ? sweepReach(it)
      : it.type === 'line' ? Math.max(...[0, 180].map((t) => { const [x, y] = polar(it.angle + t, it.length / 2, [it.x, it.y]); return Math.hypot(x - C, y - C) }))
      : Math.hypot(Math.abs(b.x - C) + b.w / 2, Math.abs(b.y - C) + b.h / 2)
    if (reach > C + 1) out.push(`${nameOf(it)} goes past the edge of the screen.`)
  }
  boxed.forEach(({ it, b }, i) => boxed.slice(i + 1).forEach(({ it: it2, b: b2 }) => {
    if (Math.abs(b.x - b2.x) < (b.w + b2.w) / 2 - NEAR && Math.abs(b.y - b2.y) < (b.h + b2.h) / 2 - NEAR) out.push(`${nameOf(it)} overlaps ${nameOf(it2)}.`)
  }))
  const labels = layout.statics.filter((p) => p.type === 'text' && p.id.startsWith('label '))
  for (const { it, b } of boxed) {
    if (labels.some((l) => l.type === 'text' && Math.abs(b.x - l.x) < (b.w + textWidth(l.text, l.size, l.font)) / 2 - NEAR &&
      Math.abs(b.y - l.y) < (b.h + l.size * getFont(l.font).height) / 2 - NEAR)) out.push(`${nameOf(it)} overlaps the dial labels.`)
  }
  readings.forEach((r, i) => {
    const mine = items.filter((it) => it.reading === i)
    const { name } = getSource(r.source)
    const inText = nameInText(getSource(r.source))
    const alert = mine.some((it) => it.type === 'alert')
    if (!mine.some((it) => it.type === 'number' || it.type === 'bar' || (it.type === 'dial' && it.needle)))
      return out.push(`${name} is not shown yet. Add a number, bar or dial for it, or remove the reading.`)
    if (!mine.some((it) => it.type === 'number' || (it.type === 'alert' && it.lost)))
      out.push(`If the ${inText} sensor fails, it would look like a real low reading. Add a number, or a warning word that shows NO DATA.`)
    const quiet = r.fixedNumber && !mine.some((it) => it.type === 'bar' || (it.type === 'dial' && it.needle))
    if ((r.warnHigh !== null || r.warnLow !== null) && !alert) out.push(quiet ? `Nothing changes when the ${inText} warning is reached. Add a warning word, or let the number change color.` : `The ${inText} warning is shown by color alone. Add a warning word.`)
  })
  return [...new Set(out)]
}

/** Farthest distance from the middle of the screen that a dial or bar reaches. */
function sweepReach(it: ItemOf<'dial'> | ItemOf<'bar'>): number {
  return Math.max(...Array.from({ length: 37 }, (_, i) => {
    const [x, y] = polar(valueToAngle(i, 0, 36, it.start, it.sweep), it.r, [it.x, it.y])
    return Math.hypot(x - C, y - C)
  }))
}
