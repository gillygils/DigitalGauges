// Puts other readings on a ready-made face, and makes them fit. The app's gallery has fixed readings on its faces with more than one.
// When the app can do this itself, use that and delete this file.
import { textWidth } from '../../app/src/gauge/fonts.ts'
import { ticks, widest } from '../../app/src/gauge/layout.ts'
import { activeReadings, defaultReading } from '../../app/src/gauge/scene.ts'
import { SOURCES, getSource, getUnit } from '../../app/src/gauge/sources.ts'

/** What each place on the face shows: the person's pick, or else what the face came with. Nothing shows twice. */
export function fill(came, picked) {
  const out = came.map((_, i) => picked[i] ?? null)
  const left = [...came, ...SOURCES.map((s) => s.id).filter((s) => s !== 'fuel_level')]
  return out.map((x, i) => {
    if (x) return x
    const free = [came[i], ...left].find((s) => !out.includes(s))
    out[i] = free
    return free
  })
}

const unit = (r) => getUnit(getSource(r.source), r.unit)
const both = (r) => (unit(r).divideLabels ? r.label : `${r.label} ${unit(r).label}`)
const TEXT = { name: (r) => r.label, unit: (r) => unit(r).label, both }
const longest = (r) => Math.max(...ticks(r.min, r.max, r.step).map((v) => String(Number((v / (unit(r).divideLabels ?? 1)).toFixed(3))).length))

export function withReadings(scene, sources, id) {
  const was = activeReadings(scene)
  if (was.every((r, i) => r.source === sources[i])) return scene
  const now = was.map((r, i) => (r.source === sources[i] ? r : { ...defaultReading(sources[i]), font: r.font, bar: r.bar, warnBar: r.warnBar, fixedNumber: r.fixedNumber }))
  if (scene.kind === 'quad') return { ...scene, quad: now }
  if (scene.kind !== 'custom') return { ...scene, single: now[0] }
  const items = scene.custom.items.flatMap((it) => {
    const a = was[it.reading], b = now[it.reading]
    if (a === b || it.type === 'line' || it.type === 'bar') return [it]
    // Words such as RICH and LEAN only suit the reading they came with.
    if (it.type === 'words' && it.show === 'own') return []
    if (it.type === 'number') {
      const [from, to] = [a, b].map((r) => textWidth(widest(r), it.size, it.font)), size = Math.floor(it.size * Math.min(1, from / to))
      return [{ ...it, size, x: id === 'engine-check-list' ? 408 - textWidth(widest(b), size, it.font) / 2 : it.x }]
    }
    if (it.type === 'words' && TEXT[it.show]) {
      const [from, to] = [a, b].map((r) => TEXT[it.show](r).length)
      return id === 'engine-check-list' ? [{ ...it, x: it.x + ((to - from) * it.size * 0.48) / 2 }] : [{ ...it, size: Math.max(20, Math.floor(it.size * Math.min(1, (1.7 * from) / to))) }]
    }
    if (it.type === 'dial' && it.labelEvery) {
      const shown = Math.max(6, Math.ceil(ticks(a.min, a.max, a.step).length / it.labelEvery))
      return [{ ...it, labelEvery: Math.ceil(ticks(b.min, b.max, b.step).length / shown), labelSize: Math.floor(it.labelSize * Math.min(1, (1.7 * longest(a)) / longest(b))) }]
    }
    return [it]
  })
  return { ...scene, custom: { readings: now, items } }
}
