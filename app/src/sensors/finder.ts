// Finds where a reading sits in the messages a car's computers send each other.
// The user says what the dash shows at a few moments, and every place in every
// message is compared with that. No knowledge of the car is needed.
import type { Place } from './setup.ts'

/** What was on the wires for a few seconds, while the dash showed `value`. */
export interface Moment {
  /** In the reading's base unit. For something on or off, 1 or 0. */
  value: number
  at: number
  /** Some of what each message said, evenly spread, as hex. */
  heard: Record<string, string[]>
}
/** `level` can be anything in a straight line, `zero` is nothing at 0, `temperature` is °C, and `switch` is on or off. */
export type Kind = 'zero' | 'level' | 'temperature' | 'switch'
export interface Found {
  place: Place
  scale: number
  offset: number
  /** From 0 to 1. */
  sure: number
  /** What it gave at each moment, in the base unit. */
  gave: number[]
}

const SAMPLES = 14
export const keyOf = (id: number, extended: boolean): string => `${id.toString(16).toUpperCase()}${extended ? 'l' : 's'}`
export const bytesOf = (hex: string): number[] => Array.from({ length: hex.length >> 1 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16))

/** Collects the newest data of every message. The gauge only sends what changed. */
export class Listener {
  readonly now = new Map<string, string>()
  private window: Map<string, string[]> | null = null
  private began = 0
  /** Messages heard since the start. */
  count = 0

  /** Reads one of the gauge's lines. */
  line(text: string): void {
    const m = /^@MSG ([0-9A-F]{1,8}) ([sl]) ((?:[0-9A-F]{2}){0,8})(?: \d+)?$/i.exec(text)
    if (!m) return
    const key = m[1].toUpperCase() + m[2], data = m[3].toUpperCase()
    this.now.set(key, data)
    this.count++
    if (this.window) { const w = this.window.get(key); if (w) w.push(data); else this.window.set(key, [data]) }
  }
  start(at: number) { this.began = at; this.window = new Map([...this.now].map(([k, d]) => [k, [d]])) }
  /** What was heard since `start`. The first bit is left out, because things may still have been moving. */
  stop(value: number): Moment {
    const heard: Moment['heard'] = {}
    for (const [k, all] of this.window ?? []) {
      const list = all.length > 4 ? all.slice(Math.floor(all.length * 0.15)) : all, n = Math.min(SAMPLES, list.length)
      heard[k] = Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)])
    }
    this.window = null
    return { value, at: this.began, heard }
  }
}

/** The number at a place, or null if the message is too short. Same sum as the firmware. */
export function numberAt(p: Omit<Place, 'id' | 'extended'>, data: number[]): number | null {
  if (p.byte + p.bytes > data.length) return null
  let v = 0
  for (let i = 0; i < p.bytes; i++) v = v * 256 + data[p.little ? p.byte + p.bytes - 1 - i : p.byte + i]
  v = Math.floor(v / 2 ** p.shift) % 2 ** p.bits
  return p.signed && v >= 2 ** (p.bits - 1) ? v - 2 ** p.bits : v
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2 }
/** How far values lie apart, without the odd ones. */
const spread = (v: number[]) => { const s = [...v].sort((a, b) => a - b), cut = Math.floor(s.length * 0.1); return s[s.length - 1 - cut] - s[cut] }

type Shape = Omit<Place, 'id' | 'extended'>
function shapes(length: number): Shape[] {
  const out: Shape[] = [], base = { little: false, signed: false }
  for (let byte = 0; byte < length; byte++) {
    for (let shift = 0; shift < 4; shift++) for (let bits = 8 - shift; bits >= 5; bits--) out.push({ ...base, byte, bytes: 1, shift, bits })
    // Two bytes, and the same without a flag at either end.
    if (byte + 1 < length) for (const little of [false, true]) for (const [shift, bits] of [[0, 16], [1, 15], [0, 15], [0, 14], [0, 12], [4, 12], [0, 10], [2, 14]]) out.push({ ...base, byte, bytes: 2, shift, bits, little })
  }
  return out
}

interface Line { scale: number; offset: number; /** How well it fits what is known about such readings, from 0 to 1. */ usual: number }

/** Steps cars often use for things that begin at zero, in km/h or rpm. */
const STEPS = [0.0078125, 0.01, 0.015625, 0.0160934, 0.02, 0.05, 0.0625, 0.1, 0.125, 0.160934, 0.2, 0.25, 0.32, 0.5, 1, 1.60934, 2, 4, 8, 10, 16, 20, 25, 32, 40, 50, 64]

function straight(x: number[], y: number[]): { scale: number; offset: number } {
  const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n
  let xx = 0, xy = 0
  for (let i = 0; i < n; i++) { xx += (x[i] - mx) ** 2; xy += (x[i] - mx) * (y[i] - my) }
  const scale = xx ? xy / xx : 0
  return { scale, offset: my - scale * mx }
}

/** The sum that turns the numbers `x` into what the dash showed. */
function lineFor(kind: Kind, x: number[], y: number[]): Line {
  const free = straight(x, y), range = Math.max(...y) - Math.min(...y), top = Math.max(...y.map(Math.abs))
  const worst = (scale: number, offset: number) => Math.max(...x.map((v, i) => Math.abs(v * scale + offset - y[i])))
  if (kind === 'temperature') {
    let best: Line = { ...free, usual: 0 }, least = Infinity
    for (const scale of [1, 0.75, 0.5]) for (const offset of [-40, -48, -50, -60, -30, 0]) {
      const off = worst(scale, offset)
      // A dash needle is no thermometer, so a few degrees are fine.
      if (off < least && off <= 5) { least = off; best = { scale, offset, usual: 1 - off / 10 } }
    }
    return best
  }
  if (free.scale > 0) {
    const xx = x.reduce((n, v) => n + v * v, 0), scale = xx ? x.reduce((n, v, i) => n + v * y[i], 0) / xx : 0, off = worst(scale, 0)
    if (off <= Math.max(top * (kind === 'level' ? 0.1 : 0.08), range * 0.08)) {
      const near = kind === 'zero' ? STEPS.map((s) => [Math.abs(Math.log(s / scale)), s]).sort((a, b) => a[0] - b[0])[0] : null
      // Speedometers and needles are a little off, so a usual step is the better guess.
      return near && near[0] < 0.06 ? { scale: near[1], offset: 0, usual: 1 } : { scale, offset: 0, usual: kind === 'zero' ? 0.6 : 0.8 }
    }
  }
  return { ...free, usual: 0 }
}

/** The best places for a reading, most likely first. Needs two moments with different values. */
export function find(kind: Kind, moments: Moment[], most = 3): Found[] {
  if (new Set(moments.map((m) => m.value)).size < 2) return []
  const y = moments.map((m) => m.value), range = Math.max(...y) - Math.min(...y)
  const found: Found[] = []
  for (const key of Object.keys(moments[0].heard)) {
    if (!moments.every((m) => m.heard[key]?.length)) continue
    const data = moments.map((m) => m.heard[key].map(bytesOf)), length = Math.min(...data.flat().map((d) => d.length))
    const id = parseInt(key.slice(0, -1), 16), extended = key.endsWith('l')
    if (kind === 'switch') { found.push(...switches(id, extended, data, y, length)); continue }
    const still = Array.from({ length }, (_, b) => new Set(data.flat().map((d) => d[b])).size === 1)
    for (const s of shapes(length)) {
      const used = Array.from({ length: s.bytes }, (_, i) => s.byte + i)
      // A byte that never changes adds nothing, so the shorter place is the better one.
      if (used.some((b) => still[b])) continue
      const seen = data.map((w) => w.map((d) => numberAt(s, d)!)), x = seen.map(median), delta = Math.max(...x) - Math.min(...x)
      const noise = Math.max(...seen.map(spread))
      if (delta < 3 || noise > delta * 0.35) continue
      // A clock runs on in every moment, whatever the dash shows.
      if (seen.every((v) => v.length > 4 && v.at(-1)! - v[0] >= 3 && v.every((n, i) => !i || n >= v[i - 1]))) continue
      if (s.bytes === 2) {
        // A low byte that jumps about while the high one rests is a counter or a checksum next to a real value.
        const [high, low] = s.little ? [s.byte + 1, s.byte] : [s.byte, s.byte + 1]
        if (data.some((w) => w.length > 4 && new Set(w.map((d) => d[high])).size === 1 && spread(w.map((d) => d[low])) > 180)) continue
      }
      const line = lineFor(kind, x, y), gave = x.map((v) => v * line.scale + line.offset)
      const off = Math.max(...gave.map((v, i) => Math.abs(v - y[i]))) / range
      if (!line.scale || off > 0.25) continue
      // Bits left out for a reason count for nothing. Those that were always 0 may be needed later.
      const spare = s.bytes === 1 && s.shift + s.bits < 8 && data.flat().every((d) => d[s.byte] >> (s.shift + s.bits) === 0) ? 1 : 0
      const fine = Math.min(1, Math.log2(delta) / 10)
      const sure = 0.35 * (1 - noise / delta) + 0.2 * (1 - off * 4) + 0.3 * line.usual + 0.1 * fine + (line.scale > 0 ? 0.05 : 0) - spare * 0.03 - s.shift * 0.004
        // Numbers of two bytes mostly begin at an even one. It only decides between equals.
        - (s.bytes === 2 && s.byte % 2 ? 0.04 : 0)
      found.push({ place: { id, extended, ...s }, scale: line.scale, offset: line.offset, sure: Math.max(0, Math.min(1, sure)), gave })
    }
  }
  found.sort((a, b) => b.sure - a.sure || a.place.id - b.place.id)
  const out: Found[] = []
  for (const f of found) {
    // Parts of the same number would only fill the list.
    if (out.some(({ place: p }) => p.id === f.place.id && p.extended === f.place.extended && (kind === 'switch' ? p.byte === f.place.byte && p.shift === f.place.shift : p.byte < f.place.byte + f.place.bytes && f.place.byte < p.byte + p.bytes))) continue
    out.push(f)
    if (out.length === most) break
  }
  return out
}

/** Single bits that were one way whenever it was on, and the other whenever it was off. */
function switches(id: number, extended: boolean, data: number[][][], y: number[], length: number): Found[] {
  const out: Found[] = []
  for (let byte = 0; byte < length; byte++) {
    const busy = new Set(data.flat().map((d) => d[byte])).size
    for (let shift = 0; shift < 8; shift++) {
      const at = data.map((w) => new Set(w.map((d) => (d[byte] >> shift) & 1)))
      if (at.some((s) => s.size > 1)) continue
      const v = at.map((s) => [...s][0]), same = v.every((b, i) => b === y[i]), other = v.every((b, i) => b === 1 - y[i])
      // A byte that does little else is a better sign than one full of numbers.
      if (same || other) out.push({ place: { id, extended, byte, bytes: 1, shift, bits: 1, little: false, signed: false }, scale: same ? 1 : -1, offset: same ? 0 : 1,
        sure: Math.max(0.3, 0.95 - (busy - 2) * 0.05 - (same ? 0 : 0.1)), gave: y })
    }
  }
  return out
}

/** The number a found place gives now, or null. */
export function valueNow(f: Pick<Found, 'place' | 'scale' | 'offset'>, listener: Listener): number | null {
  const data = listener.now.get(keyOf(f.place.id, f.place.extended)), v = data === undefined ? null : numberAt(f.place, bytesOf(data))
  return v === null ? null : v * f.scale + f.offset
}
