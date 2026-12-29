// The demo is the whole app at its own address, with pretend gauges and a
// storage that is gone when the page closes. It never sees real faces.
import type { Pipe } from '../link/link.ts'
import type { Scene } from '../gauge/scene.ts'
import { PretendGauge } from './pretend.ts'

export const isDemo = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')

export interface Seen { scene: Scene; image: HTMLImageElement | null }
interface Choice { choose: (g: PretendGauge) => void; cancel: () => void }

class Demo {
  gauges = [new PretendGauge('A1B2C3D41A2B', 'Gauge-1A2B'), new PretendGauge('A1B2C3D43C4D', 'Gauge-3C4D')]
  /** What was sent to each gauge, to draw it on its screen. */
  scenes = new Map<string, Seen>()
  /** Set while the list of gauges is open. */
  choice: Choice | null = null
  private heard = new Set<() => void>()
  version = 0

  constructor() { for (const g of this.gauges) g.onChange = () => this.changed() }
  changed() {
    this.version++
    for (const f of this.heard) f()
  }
  listen = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f) } }

  /** The gauge the app is talking to, or the one it used last. */
  get shown(): PretendGauge {
    const now = this.gauges.find((g) => g.connected)
    if (now) this.last = now
    return this.last
  }
  private last = this.gauges[0]

  keep(name: string, seen: Seen) {
    this.scenes.set(`${this.shown.id}/${name}`, seen)
    this.changed()
  }
  face(g: PretendGauge): Seen | null {
    const f = g.faces.find((x) => x.slot === g.current)
    return f ? this.scenes.get(`${g.id}/${f.name}`) ?? null : null
  }

  /** Stands in for the phone's own list of Bluetooth devices. */
  async open(key?: string): Promise<Pipe> {
    const known = key ? this.gauges.find((g) => g.key === key && g.on) : undefined
    const g = known ?? await new Promise<PretendGauge>((done, fail) => {
      this.choice = {
        choose: (x) => { this.choice = null; this.changed(); done(x) },
        cancel: () => { this.choice = null; this.changed(); fail(Object.assign(new Error('Cancelled'), { name: 'NotFoundError' })) },
      }
      this.changed()
    })
    await new Promise((r) => setTimeout(r, 500))
    return g.connect()
  }
}

export const demo = isDemo() ? new Demo() : null

/** Swaps the browser's storage for one in memory. Must run before the app starts. */
export function swapStorage(): void {
  const kept = new Map<string, string>()
  const memory: Storage = {
    get length() { return kept.size },
    key: (i) => [...kept.keys()][i] ?? null,
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => { kept.set(k, String(v)) },
    removeItem: (k) => { kept.delete(k) },
    clear: () => kept.clear(),
  }
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true })
}
