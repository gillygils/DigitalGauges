// A pretend car, for trying the search for readings without one. Its messages
// are like those of an older VW, with counters, checksums and clocks between them.
import { keyOf } from '../sensors/finder.ts'

export interface Dash { rpm: number; /** km/h */ speed: number; /** °C */ coolant: number; /** Liters, of 55. */ fuel: number; lights: boolean }

export class PretendCar {
  dash: Dash = { rpm: 820, speed: 0, coolant: 88, fuel: 21, lights: false }
  private n = 0
  private readonly random: () => number
  constructor(random: () => number = Math.random) { this.random = random }

  /** Every message at this moment, as the gauge would report it. */
  step(): Map<string, string> {
    const { rpm, speed, coolant, fuel, lights } = this.dash, n = this.n++, any = (k: number) => Math.floor(this.random() * k)
    const out = new Map<string, string>()
    const put = (id: number, b: number[], long = false) => out.set(keyOf(id, long), b.map((v) => (v & 255).toString(16).padStart(2, '0').toUpperCase()).join(''))
    // Nobody holds a pedal perfectly still, and idle hunts a little.
    const turns = rpm ? Math.max(0, Math.round((rpm + Math.sin(n / 3) * 12 + any(14) - 7) * 4)) : 0
    const v = speed ? Math.round((speed + Math.sin(n / 5) * 0.4) * 100) : 0, load = rpm ? 20 + Math.round(rpm / 90) + any(3) : 0
    put(0x280, [rpm ? 0 : 1, load, turns, turns >> 8, load - 2, Math.round(rpm / 60), 14 + any(2), load])
    put(0x288, [[0x40, 0x9c, 0xd2, 0x15][n % 4], (coolant + 48) / 0.75, 0, speed ? 1 : 0, 0, 78, 210, 30 + any(2)])
    put(0x320, [speed ? 0 : 2, 0, Math.round(fuel) | (fuel < 7 ? 128 : 0), (v << 1) | 1, v >> 7, 0, (v / 32) << 6, v / 128])
    put(0x420, [0, 118, 119, coolant * 0.9 + 60, (coolant + 48) / 0.75, 0, lights ? 80 : 0, 0])
    put(0x1a0, [0, 64, v << 1, v >> 7, 254, 254, 0, 16 * (n % 16)])
    put(0x4a0, [0, 1, 2, 3].flatMap((k) => { const w = v ? v + k * 3 + any(5) : 0; return [w << 1, w >> 7] }))
    put(0x050, [n % 256, any(256), 0, any(256)])
    put(0x5e0, [0, n / 7, n / 7 / 256, 18, 30 + n / 400])
    put(0x5d0, [128, lights ? 0x4a : 0x42, 0, 7])
    put(0x700, Array.from({ length: 8 }, () => any(256)))
    put(0x470, [0, 0, lights ? 90 : 100, 136 + any(2), 0])
    put(0x18ff0017, [3, 200 - n / 60, 255, 255, 0, 1, 2, 9], true)
    return out
  }
}
