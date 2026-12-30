import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { SIZE, nextAlerts } from '../gauge/layout.ts'
import { GaugePainter } from '../gauge/render.ts'
import { activeReadings, type Reading } from '../gauge/scene.ts'
import { getUnit, sourceOf } from '../gauge/sources.ts'
import { Range, Switch } from '../ui/fields.tsx'
import { unpackSetup, whereFrom } from '../sensors/setup.ts'
import { Icon } from '../ui/icons.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { demo } from './demo.ts'
import type { PretendGauge } from './pretend.ts'

const useDemo = () => useSyncExternalStore(demo!.listen, () => demo!.version)

/** Whether this gauge has something to read a value from. */
function hasReading(g: PretendGauge, r: Reading): boolean {
  if (g.madeUp) return true
  const from = whereFrom(unpackSetup(g.setup), r.source)
  return from !== 'Nothing yet' && from !== 'Needs a sensor'
}

/** In the unit on the face. */
const shownOf = (r: Reading, base: number | null): number | null => { const u = getUnit(sourceOf(r), r.unit); return base === null ? null : base * u.scale + u.offset }

/** What the pretend gauge shows right now. */
export function PretendScreen({ g }: { g: PretendGauge }) {
  useDemo()
  const canvas = useRef<HTMLCanvasElement>(null)
  const seen = demo!.face(g)
  const night = g.night
  const painter = useMemo(() => seen && new GaugePainter(seen.scene, night ? 'night' : 'day', seen.image), [seen, night])
  const blank = !g.on || g.saving || !!g.code || !painter
  useEffect(() => {
    if (blank || !seen || !painter) return
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!
    const readings = activeReadings(seen.scene)
    const fromCar = new Set(g.madeUp ? [] : unpackSetup(g.setup).messages.map((m) => m.source as string))
    let raf = 0, last = 0
    let alerts = readings.map(() => ({ high: false, low: false }))
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < 33) return
      last = now
      const values = readings.map((r, i) => (fromCar.has(r.source) ? shownOf(r, g.carValue(r.source)) : hasReading(g, r) ? r.min + (r.max - r.min) * (0.5 - 0.5 * Math.cos(now / 1900 + i)) : null))
      alerts = readings.map((r, i) => nextAlerts(alerts[i], values[i], r))
      painter.paint(ctx, values.map((v, i) => ({ shown: v ?? readings[i].min, value: v, alerts: alerts[i] })), now / 1000)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [blank, seen, painter, g])
  return (
    <span className="pretend-screen">
      {blank ? <span className="pretend-text">{!g.on ? '' : g.code ? <><small>Code</small><b>{g.code}</b></> : g.saving ? '' : <em>Open the app to set me up</em>}</span>
        : <canvas ref={canvas} width={SIZE} height={SIZE} aria-label="The pretend gauge's screen" role="img" />}
    </span>
  )
}

/** The pretend gauge, always in sight. Drag it out of the way, or tap it to see it large. */
export function PretendBubble() {
  useDemo()
  const g = demo!.shown
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const from = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    from.current = { x: e.clientX, y: e.clientY, left: b.left, top: b.top, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    const f = from.current
    if (!f || (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6)) return
    f.moved = true
    setAt({ x: Math.min(innerWidth - 80, Math.max(4, f.left + e.clientX - f.x)), y: Math.min(innerHeight - 80, Math.max(4, f.top + e.clientY - f.y)) })
  }
  const caption = !g.on ? 'Switched off' : g.code ? 'Waiting for its code' : g.saving ? 'Saving' : !g.faces.length ? 'New, with no faces yet'
    : g.madeUp ? 'Showing made-up readings' : 'Showing pretend sensor and car readings'
  return <>
    {/* The code is shown large above the box to type it in. */}
    {!g.code && <button className="bubble" style={at ? { left: at.x, top: at.y, right: 'auto', bottom: 'auto' } : undefined} aria-label="Look at the pretend gauge"
      onPointerDown={down} onPointerMove={move} onPointerUp={() => { if (from.current && !from.current.moved) setOpen(true); from.current = null }}
      onClick={(e) => { if (e.detail === 0) setOpen(true) }}>
      <PretendScreen g={g} />
      <i>Demo</i>
    </button>}
    {demo!.choice && <Sheet title="Choose a gauge" onClose={() => demo!.choice?.cancel()}>
      <p className="hint">On a real phone, its own Bluetooth list opens here.</p>
      <div className="choices">
        {demo!.gauges.map((x) => <button key={x.id} className="btn" disabled={!x.on} onClick={() => demo!.choice?.choose(x)}>{x.name}</button>)}
      </div>
    </Sheet>}
    {open && <Sheet title={g.name} onClose={() => setOpen(false)}>
      <div className="pretend-large"><PretendScreen g={g} /></div>
      <p className="hint">{caption}. This is a pretend gauge. The app sends it the same messages as a real one, but how long sending takes is a guess.</p>
      {g.on && g.listens && <CarDash g={g} />}
      <div className="buttons">
        <button className="btn" onClick={() => g.power(!g.on)}><Icon name="gauge" /> {g.on ? 'Switch it off' : 'Switch it on'}</button>
        <button className="btn" onClick={() => location.reload()}>Start the demo over</button>
        <button className="btn" onClick={() => { location.href = location.pathname }}>Leave the demo</button>
      </div>
    </Sheet>}
  </>
}

const DIALS = [{ key: 'rpm', name: 'Engine', unit: 'rpm', max: 6500, step: 10 }, { key: 'speed', name: 'Speed', unit: 'km/h', max: 200, step: 1 }, { key: 'coolant', name: 'Coolant', unit: '°C', max: 130, step: 1 }, { key: 'fuel', name: 'Fuel', unit: 'liters of 55', max: 55, step: 1 }] as const

/** The pretend car, for trying the search for its readings. */
export function CarDash({ g }: { g: PretendGauge }) {
  const [dash, setDash] = useState({ ...g.car.dash })
  const set = (patch: Partial<typeof dash>) => { Object.assign(g.car.dash, patch); setDash({ ...g.car.dash }) }
  return <section className="block" aria-label="The pretend car's dash">
    <h3>The pretend car's dash</h3>
    {DIALS.map((d) => <div className="slider" key={d.key}>
      <label htmlFor={`car-${d.key}`}>{d.name} <span>{dash[d.key]} {d.unit}</span></label>
      <Range id={`car-${d.key}`} min={0} max={d.max} step={d.step} value={dash[d.key]} onChange={(e) => set({ [d.key]: e.target.valueAsNumber })} />
    </div>)}
    <Switch label="Lights" checked={dash.lights} onChange={(lights) => set({ lights })} />
  </section>
}
