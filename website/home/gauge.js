// A live gauge, drawn by the app's own code, so it always matches the product.
import { ownOf } from '../../app/src/gauge/gallery.ts'
import { buildLayout } from '../../app/src/gauge/layout.ts'
import { fill } from '../../app/src/gauge/picks.ts'
import { GaugePainter, drawFace, drawLive, drawStatics } from '../../app/src/gauge/render.ts'
import { activeReadings, stillValue } from '../../app/src/gauge/scene.ts'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const REST = { boost: 14.2, rpm: 4200, speed: 62, oil_pressure: 58, fuel_pressure: 52, lambda: 12.4, coolant_temp: 194, battery: 14.1, oil_temp: 215, intake_temp: 95, fuel_level: 62 }
/** How far each reading jumps when the page is scrolled fast. Temperatures and volts would not. */
const REV = { boost: 11, rpm: 2600, speed: 60, oil_pressure: 22 }
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const ease = (t) => t * t * (3 - 2 * t)

/** A ready-made face. `picks` has a reading's id for each place, or nothing where the face keeps its own. */
export const build = (face, picks = []) => face.build(fill(ownOf(face), picks.map((source) => (source ? { source } : null))))

export class Gauge {
  constructor(canvas, scene, theme = 'day') {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.theme = theme
    this.back = document.createElement('canvas')
    this.started = calm ? -1e9 : null     // when its first sweep began
    this.rev = canvas.hasAttribute('data-rev')
    this.use(scene)
    if (canvas.dataset.face) { all.set(canvas, this); seen.observe(canvas) }
  }
  use(scene) {
    this.scene = scene; this.layout = buildLayout(scene); this.readings = activeReadings(scene); this.size = 0; this.last = ''
    // The app's painter knows how animated faces move, at the screen's own 480 pixels.
    this.painter = scene.kind === 'animated' ? new GaugePainter(scene, this.theme, null) : null; this.drawn = 0
    this.still = stillValue(scene)
  }
  /** `values` by reading. Draws only when something changed. */
  draw(values) {
    const size = Math.min(960, Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio, 2)))
    if (!size) return
    const palette = this.scene.colors[this.theme]
    if (size !== this.size) {
      this.size = this.canvas.width = this.canvas.height = this.back.width = this.back.height = size
      const b = this.back.getContext('2d'); b.scale(size / 480, size / 480)
      drawFace(b, this.scene, this.theme, null); drawStatics(b, this.layout, palette, this.theme)
      this.ctx.scale(size / 480, size / 480); this.last = ''
    }
    const frames = this.readings.map((r) => {
      // Null is a sensor that does not answer.
      if (values[r.source] === null) return { shown: r.min, value: null, alerts: { high: false, low: false } }
      const v = clamp(values[r.source], r.min, r.max)
      return { shown: v, value: v, alerts: { high: r.warnHigh !== null && v >= r.warnHigh, low: r.warnLow !== null && v <= r.warnLow } }
    })
    const now = frames.map((f) => f.value?.toFixed(3)).join()
    // Animated faces always move, at 30 pictures a second.
    const time = this.painter && !calm ? performance.now() / 1000 : 0
    if (now === this.last && (!this.painter || calm || time - this.drawn < 0.032)) return
    this.last = now; this.drawn = time
    if (this.painter) {
      this.screen ??= Object.assign(document.createElement('canvas'), { width: 480, height: 480 }).getContext('2d', { willReadFrequently: true })
      this.painter.paint(this.screen, frames, time)
      this.ctx.drawImage(this.screen.canvas, 0, 0, 480, 480)
      return
    }
    this.ctx.drawImage(this.back, 0, 0, 480, 480)
    drawLive(this.ctx, this.layout, palette, this.theme, frames)
  }
  /** Lowest to highest and back to `to`, the way a car's gauges sweep when it is switched on. */
  sweep(now, to = REST, extra = 0) {
    if (this.started === null) return this.at(() => 0)
    // An animated face takes its time, so every stage is seen.
    const t = (now - this.started) / (this.painter ? 5000 : 1000)
    const up = ease(clamp(t / 0.75)), down = ease(clamp((t - 0.85) / 0.8))
    this.draw(this.at((r, rest) => (t < 0.85 ? up : 1 + (rest - 1) * down), to, extra))
  }
  at(share, to = REST, extra = 0) {
    const out = {}
    for (const r of this.readings) {
      const rest = (clamp((this.still ?? to[r.source]) + extra * (REV[r.source] ?? 0), r.min, r.max) - r.min) / (r.max - r.min)
      out[r.source] = r.min + (r.max - r.min) * share(r, rest)
    }
    return out
  }
}
export const all = new Map(), inView = new Set()
const seen = new IntersectionObserver((list) => {
  for (const e of list) {
    const g = all.get(e.target)
    if (!e.isIntersecting) { inView.delete(g); continue }
    inView.add(g)
    g.started ??= performance.now() + Number(e.target.dataset.wait ?? 0)
  }
}, { threshold: 0.15 })
