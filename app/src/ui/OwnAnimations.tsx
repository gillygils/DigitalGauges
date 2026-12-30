import { useEffect, useRef, useState } from 'react'
import { MAX_CLIPS, busy, clipBytes, rangeOf, rangeProblem, type Clip, type Plays } from '../gauge/clips.ts'
import { exportFace, MAX_BYTES } from '../gauge/face.ts'
import { GaugePainter } from '../gauge/render.ts'
import { activeReadings, newOutline, type Scene, type Theme } from '../gauge/scene.ts'
import { sourceOf } from '../gauge/sources.ts'
import { Choice, NumberField, Range, Section, SelectField, Switch } from './fields.tsx'
import { RATES, firstSettings, framesOf, prepare, readSource, type Settings, type Source } from './importClip.ts'
import { Sheet } from './Sheet.tsx'
import type { Edit } from './useScene.ts'

const PLAYS: { value: Plays; label: string }[] = [{ value: 'always', label: 'All the time' }, { value: 'range', label: 'Only in a range' }, { value: 'follow', label: 'With the reading' }]

/** A small gauge that moves. */
function Moving({ scene, theme, image }: { scene: Scene; theme: Theme; image: HTMLImageElement | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const painter = new GaugePainter(scene, theme, image), ctx = ref.current!.getContext('2d', { willReadFrequently: true })!
    const frames = activeReadings(scene).map((r) => { const v = r.min + (r.max - r.min) * 0.6; return { shown: v, value: v, alerts: { high: false, low: false } } })
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const tick = (now: number) => { painter.paint(ctx, frames, still ? 0 : now / 1000); if (!still) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [scene, theme, image])
  return <canvas ref={ref} width={480} height={480} role="img" aria-label="Your animation on the gauge" />
}

function Slider({ id, label, value, min, max, step = 1, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return <div className="slider"><label htmlFor={id}>{label}</label><Range id={id} min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.valueAsNumber)} /></div>
}
const seconds = (v: number) => `${v.toFixed(1)} s`

function ImportSheet({ from, scene, image, theme, onUse, onClose }: { from: Source; scene: Scene; image: HTMLImageElement | null; theme: Theme; onUse: (c: Clip) => void; onClose: () => void }) {
  const [s, setS] = useState<Settings>(() => firstSettings(from, scene.clips.reduce((n, c) => n + clipBytes(c), 0)))
  const [made, setMade] = useState<{ clip: Clip; preview: Scene; busy: number; size: number | null; problem: string | null } | null>(null)
  const [working, setWorking] = useState(true)
  const set = (patch: Partial<Settings>) => { setWorking(true); setS((old) => ({ ...old, ...patch })) }

  useEffect(() => {
    // Waits until a slider rests, and lets the page show that it is working.
    const later = setTimeout(() => {
      const r = activeReadings(scene)[0]
      const clip: Clip = { ...prepare(from, s), id: Math.max(0, ...scene.clips.map((c) => c.id)) + 1, x: 240, y: 240, plays: 'always', reading: 0, source: r.source, unit: r.unit, from: null, to: null }
      const preview = { ...scene, clips: [...scene.clips, clip] }
      let size: number | null = null, problem: string | null = null
      try { size = exportFace('x', preview, image).length } catch (e) { problem = (e as Error).message }
      setMade({ clip, preview, busy: busy(clip), size, problem })
      setWorking(false)
    }, 150)
    return () => clearTimeout(later)
  }, [from, s, scene, image])

  const moves = from.frames.length > 1, frames = framesOf(s, from)
  return (
    <Sheet title="Your animation" onClose={onClose}>
      <div className="custom-look" aria-busy={working}>{made && <Moving scene={made.preview} theme={theme} image={image} />}</div>
      {from.note && <p className="hint">{from.note}</p>}
      <div>
        <Switch label="Fill the whole screen" checked={s.fill} onChange={(fill) => set({ fill, scale: fill && s.scale === 1 ? 2 : s.scale })} />
        {!from.hasClear && <Switch label="Remove the background" checked={s.clear} onChange={(clear) => set({ clear })} />}
        <Choice label="Detail" value={String(s.scale)} onChange={(v) => set({ scale: Number(v) as Settings['scale'] })}
          options={[...(s.fill && moves ? [] : [{ value: '1', label: 'Fine' }]), { value: '2', label: 'Normal' }, { value: '4', label: 'Blocky' }]} />
        {moves && <Choice label="Smoothness" value={String(s.rate)} onChange={(v) => set({ rate: Number(v) })} options={RATES.map((r, i) => ({ value: String(r), label: ['Low', 'Medium', 'High'][i] }))} />}
      </div>
      {!s.fill && <Slider id="clip-size" label="Size" min={60} max={480} step={4} value={s.size} onChange={(size) => set({ size })} />}
      {from.seconds > 0.5 && moves && <>
        <Slider id="clip-start" label={`Starts at ${seconds(s.start)}`} min={0} max={Math.max(0.1, from.seconds - 0.3)} step={0.1} value={s.start} onChange={(start) => set({ start, seconds: Math.min(s.seconds, from.seconds - start) })} />
        <Slider id="clip-length" label={`Length ${seconds(Math.min(s.seconds, frames / s.rate))}`} min={0.3} max={Math.max(0.4, from.seconds - s.start)} step={0.1} value={s.seconds} onChange={(v) => set({ seconds: v })} />
      </>}
      <p className="hint" aria-live="polite">{working ? 'Working on it...' : made?.size ? `The whole face takes ${(made.size / 1048576).toFixed(2)} of ${(MAX_BYTES / 1048576).toFixed(2)} MB.` : ''}</p>
      {!working && made?.problem && <p className="error" role="alert">{made.problem}</p>}
      {!working && made && made.clip.most < s.rate && <p className="hint">It flashes quickly, which can trigger seizures in some people. It plays slower to stay safe.</p>}
      {!working && made && made.busy > 0.35 && <p className="hint">Much of the picture changes in each frame, so the gauge may play it slower than shown here. A still background helps.</p>}
      <button className="big" disabled={working || !made || !!made.problem} onClick={() => onUse(made!.clip)}>Use this animation</button>
      <p className="hint">It stays on your devices and your gauge. Use only pictures and videos you are allowed to use.</p>
    </Sheet>
  )
}

/** Adds the user's own animations to a face, and sets when each one plays. */
export function OwnAnimations({ scene, image, theme, edit }: { scene: Scene; image: HTMLImageElement | null; theme: Theme; edit: Edit }) {
  const input = useRef<HTMLInputElement>(null)
  const [from, setFrom] = useState<Source | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState<number | null>(null)
  const readings = activeReadings(scene)
  const open = async (files: File[]) => {
    setError(null)
    setReading(0)
    try { setFrom(await readSource(files, setReading)) } catch (e) { setError((e as Error).message) }
    setReading(null)
  }
  const change = (id: number, patch: Partial<Clip>, tag?: string) => edit((s) => ({ ...s, clips: s.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), tag)

  return (
    <Section title="Your own animation" tour="own-animation">
      {!scene.clips.length && <p className="hint">Add a GIF, a short video or a few pictures. It plays behind the numbers. The app shrinks it to fit the gauge.</p>}
      {scene.clips.map((c, i) => {
        const r = readings[c.reading] ?? readings[0], at = rangeOf(c, r) ?? { from: null, to: null }
        // Limits are kept in the unit they were typed in.
        const setRange = (patch: { from?: number | null; to?: number | null }) => {
          const next = { ...at, ...patch }, problem = rangeProblem(next.from, next.to)
          if (!problem) change(c.id, { ...next, source: r.source, unit: r.unit })
          return problem
        }
        const plays = (v: Plays) => change(c.id, { plays: v, source: r.source, unit: r.unit,
          ...(v === 'range' ? { from: at.from ?? Number((r.min + (r.max - r.min) * 0.5).toFixed(r.decimals)), to: at.to } : v === 'follow' ? { from: at.from ?? r.min, to: at.to ?? r.max } : {}) })
        const fills = c.w * c.scale >= 480 && c.h * c.scale >= 480
        return <div className="block" key={c.id} role="group" aria-label={`Animation ${i + 1}`}>
          <h3>Animation {i + 1}</h3>
          <div>
            <SelectField label="Plays" value={c.plays} options={PLAYS.filter((p) => p.value !== 'follow' || c.frames > 1)} onChange={(v) => plays(v as Plays)} />
            {c.plays !== 'always' && <>
              {readings.length > 1 && <SelectField label="Reading" value={String(readings[c.reading] ? c.reading : 0)} options={readings.map((x, k) => ({ value: String(k), label: sourceOf(x).name }))}
                onChange={(v) => { const x = readings[Number(v)]; change(c.id, { reading: Number(v), source: x.source, unit: x.unit, from: x.min, to: x.max }) }} />}
              {(['from', 'to'] as const).map((k) => {
                const v = at[k], follow = c.plays === 'follow'
                return <div key={k}>
                  {!follow && <Switch label={k === 'from' ? 'Has a lowest value' : 'Has a highest value'} checked={v !== null} onChange={(on) => { setRange({ [k]: on ? (k === 'from' ? r.min : r.max) : null }) }} />}
                  {v !== null && <NumberField label={follow ? (k === 'from' ? 'First frame at' : 'Last frame at') : k === 'from' ? 'From' : 'Up to'} value={v} step={r.step / 5} onCommit={(n) => setRange({ [k]: n })} />}
                </div>
              })}
            </>}
          </div>
          {c.frames > 1 && c.plays !== 'follow' && c.most > 1 && <Slider id={`clip-fps-${c.id}`} label="Speed" min={1} max={c.most} value={c.fps} onChange={(fps) => change(c.id, { fps }, `clip-fps-${c.id}`)} />}
          {!fills && <>
            <Slider id={`clip-x-${c.id}`} label="Left to right" min={0} max={480} value={c.x} onChange={(x) => change(c.id, { x }, `clip-x-${c.id}`)} />
            <Slider id={`clip-y-${c.id}`} label="Top to bottom" min={0} max={480} value={c.y} onChange={(y) => change(c.id, { y }, `clip-y-${c.id}`)} />
          </>}
          <div className="buttons"><button className="btn" onClick={() => edit((s) => ({ ...s, clips: s.clips.filter((x) => x.id !== c.id) }))}>Remove animation {i + 1}</button></div>
        </div>
      })}
      <div className="buttons">
        {scene.clips.length < MAX_CLIPS && <button className="btn" disabled={reading !== null} onClick={() => input.current!.click()}>
          {reading !== null ? `Opening... ${reading ? `${Math.round(reading * 100)}%` : ''}` : scene.clips.length ? 'Add another' : 'Add an animation'}</button>}
        {scene.clips.length > 0 && !scene.outline && <button className="btn" onClick={() => edit((s) => ({ ...s, outline: { ...newOutline(s.colors), day: '#000000', night: '#000000', on: 'all' } }))}>Outline the numbers</button>}
        <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void open(files) }} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <details className="more">
        <summary>Tips for making your own</summary>
        <ul>
          <li>Draw it square, 480 by 480 pixels, and keep the corners empty. The screen is round.</li>
          <li>Use flat colors and thick shapes. All frames together get 15 colors.</li>
          <li>Keep the background still, or see-through. It plays more smoothly.</li>
          <li>Make a loop of 1 to 3 seconds that ends where it began.</li>
          <li>Leave a calm place for the number.</li>
          <li>Save it as a GIF, or as pictures numbered in order.</li>
        </ul>
      </details>
      <p className="hint">Needs gauge program 1.5.0 or newer. Up to {MAX_CLIPS} fit on a face, for example one for normal and one for too hot.</p>
      {from && <ImportSheet from={from} scene={scene} image={image} theme={theme} onClose={() => setFrom(null)}
        onUse={(c) => { edit((s) => ({ ...s, clips: [...s.clips, c] })); setFrom(null) }} />}
    </Section>
  )
}
