import { useEffect, useMemo, useRef, useState } from 'react'
import { SIZE, formatValue, nextAlerts, quarterAt } from '../gauge/layout.ts'
import { rangeAt } from '../gauge/bands.ts'
import { GaugePainter, type Frame, type Mood } from '../gauge/render.ts'
import { activeReadings, type Reading, type Scene, type Theme } from '../gauge/scene.ts'
import { getSource, getUnit } from '../gauge/sources.ts'
import type { Item } from '../gauge/items.ts'
import { Range } from './fields.tsx'
import { PartEditor, type PickPart } from './PartEditor.tsx'
import type { Edit } from './useScene.ts'

const SCREEN_MM = 53.3
// The short side, because the long side is wider than a phone.
const CARD_MM = 53.98
const CARD_KEY = 'gauge-studio.px-per-mm'
const GLIDE_MS = 60
/** The gauge fades a bar in 5 steps, 50 ms apart. */
const FADE_MS = 250
const FADE_STEPS = 5

const loadScale = () => {
  try {
    const v = Number(localStorage.getItem(CARD_KEY))
    return v >= 2 && v <= 12 ? v : 96 / 25.4
  } catch {
    return 96 / 25.4
  }
}

interface Props {
  scene: Scene
  image: HTMLImageElement | null
  theme: Theme
  onTheme: (t: Theme) => void
  selected: number
  onSelect: (i: number) => void
  part: Item | null
  onPart: PickPart
  edit: Edit
  /** Hears where the simulated value is on the scale, from 0 to 1. */
  onSim?: (share: number) => void
}

interface Sim { key: string; value: number; lost: boolean }

const freshSim = (r: Reading): Sim =>
  ({ key: `${r.source}/${r.unit}/${r.min}/${r.max}`, value: r.min + (r.max - r.min) * 0.6, lost: false })

export function Stage({ scene, image, theme, onTheme, selected, onSelect, part, onPart, edit, onSim }: Props) {
  const readings = activeReadings(scene)
  const [sims, setSims] = useState(() => readings.map(freshSim))
  const [sweeping, setSweeping] = useState(false)
  const [actual, setActual] = useState(false)
  const [pxPerMm, setPxPerMm] = useState(loadScale)
  const canvas = useRef<HTMLCanvasElement>(null)

  // A new reading or range starts from a value that fits it.
  const fresh = readings.map(freshSim)
  if (fresh.length !== sims.length || fresh.some((s, i) => s.key !== sims[i].key))
    setSims(fresh.map((s, i) => (sims[i]?.key === s.key ? sims[i] : sims.find((old) => old.key === s.key) ?? s)))

  const change = (patch: Partial<Sim>) => setSims((all) => all.map((s, i) => (i === selected ? { ...s, ...patch } : s)))

  const painter = useMemo(() => new GaugePainter(scene, theme, image), [scene, theme, image])
  const frames = useRef<(Frame & { key: string; faded: number; was: Mood; mood: Mood })[]>([])
  const last = useRef(0)

  useEffect(() => {
    if (sims.length !== activeReadings(scene).length) return
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    frames.current = activeReadings(scene).map((r, i) => {
      const { key, value, lost } = sims[i]
      const old = frames.current[i]?.key === key ? frames.current[i] : null
      const reading = lost ? null : value
      const alerts = nextAlerts(old?.alerts ?? { high: false, low: false }, reading, r)
      const mood = { warn: alerts.high || alerts.low, range: rangeAt(r.bands?.list, reading, r) }
      const same = !old || (old.mood.warn === mood.warn && old.mood.range === mood.range)
      const faded = same ? old?.faded ?? 1 : 0
      return { key, shown: old?.shown ?? value, value: reading, alerts, mood, was: same ? old?.was ?? mood : old.mood, faded, fade: Math.round(faded * FADE_STEPS) / FADE_STEPS }
    })
    last.current = performance.now()
    const paint = (now: number) => {
      const ms = Math.max(0, now - last.current)
      const step = 1 - Math.exp(-ms / GLIDE_MS)
      last.current = now
      let moving = false
      activeReadings(scene).forEach((r, i) => {
        const f = frames.current[i]
        const goal = f.value ?? r.min
        f.shown += (goal - f.shown) * step
        if (Math.abs(goal - f.shown) < (r.max - r.min) / 2000) f.shown = goal
        else moving = true
        if (f.faded < 1) {
          f.faded = Math.min(1, f.faded + ms / FADE_MS)
          f.fade = Math.round(f.faded * FADE_STEPS) / FADE_STEPS
          moving = true
        }
      })
      // Animated faces always move, unless the phone asks for less movement.
      painter.paint(ctx, frames.current, still ? 0 : now / 1000)
      if (moving || (scene.kind === 'animated' && !still)) raf = requestAnimationFrame(paint)
    }
    paint(last.current)
    return () => cancelAnimationFrame(raf)
  }, [painter, sims, scene])

  useEffect(() => {
    if (!sweeping) return
    let raf = 0
    const from = performance.now()
    const tick = (now: number) => {
      const all = activeReadings(scene)
      // Each reading is a little behind the one before, so they do not move as one.
      setSims((old) => old.map((s, i) => {
        const r = all[i]
        return r ? { ...s, value: r.min + (r.max - r.min) * (0.5 - 0.5 * Math.cos((now - from) / 1500 - i * 0.7)) } : s
      }))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [sweeping, scene])

  const reading = readings[selected] ?? readings[0]
  const { value, lost } = sims[selected] ?? fresh[0]
  const { min, max } = reading
  const showing = (r: Reading, s: Sim) => {
    const u = getUnit(getSource(r.source), r.unit)
    return s.lost ? 'No data' : formatValue(s.value, r.decimals) + (u.divideLabels ? '' : ` ${u.label}`)
  }
  const name = getSource(reading.source).name
  const summary = readings.map((r, i) => `${getSource(r.source).name} ${showing(r, sims[i] ?? fresh[i])}`).join(', ')
  const over = (max - min) * 0.05

  return (
    <section className={`stage ${theme} ${scene.kind}`} aria-label="Preview">
      <div className="stage-tools" data-tour="tools">
        <div className="segmented" role="group" aria-label="Colors to preview">
          {(['day', 'night'] as const).map((t) => (
            <button key={t} aria-pressed={theme === t} onClick={() => onTheme(t)}>{t === 'day' ? 'Day' : 'Night'}</button>
          ))}
        </div>
        <button className="btn" aria-pressed={actual} onClick={() => setActual(!actual)}>Actual size</button>
      </div>

      <div className="gauge-space">
        <div className="gauge-box">
        <canvas ref={canvas} width={SIZE} height={SIZE} className={actual ? 'gauge actual' : 'gauge'}
          style={actual ? { width: SCREEN_MM * pxPerMm } : undefined}
          role="img" aria-label={`Gauge preview: ${summary}`}
          onClick={(e) => {
            if (scene.kind !== 'quad') return
            const box = e.currentTarget.getBoundingClientRect()
            onSelect(quarterAt(((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE))
          }} />
        {scene.kind === 'custom' && scene.custom && <PartEditor face={scene.custom} part={part} onPart={onPart} edit={edit} />}
        </div>
        {actual && (
          <label className="card-match">
            <span className="card-bar" style={{ width: CARD_MM * pxPerMm }} />
            <span>Hold a bank card to the bar and drag until its short side matches.</span>
            <Range min={2} max={12} step={0.02} value={pxPerMm}
              onChange={(e) => {
                setPxPerMm(e.target.valueAsNumber)
                try { localStorage.setItem(CARD_KEY, e.target.value) } catch { /* it still works until reload */ }
              }} />
          </label>
        )}
      </div>

      <div className="sim" data-tour="sim">
        {readings.length > 1 && (
          <div className="segmented" role="group" aria-label="Reading to edit and simulate">
            {readings.map((r, i) => (
              <button key={i} aria-pressed={i === selected} onClick={() => onSelect(i)}>{r.label || getSource(r.source).label}</button>
            ))}
          </div>
        )}
        <div className="sim-head">
          <label htmlFor="sim-value">Simulated {name}</label>
          <output htmlFor="sim-value">{showing(reading, sims[selected] ?? fresh[0])}</output>
        </div>
        <Range id="sim-value" data-pick="slider" min={min - over} max={max + over} step={(max - min) / 1000} value={value}
          disabled={lost} onChange={(e) => { setSweeping(false); change({ value: e.target.valueAsNumber }); onSim?.((e.target.valueAsNumber - min) / (max - min)) }} />
        <div className="sim-buttons">
          <button className="btn" aria-pressed={sweeping} onClick={() => setSweeping(!sweeping)}>
            {sweeping ? 'Stop sweep' : 'Sweep'}
          </button>
          <button className="btn" aria-pressed={lost} onClick={() => change({ lost: !lost })}>Lose sensor</button>
        </div>
      </div>
    </section>
  )
}
