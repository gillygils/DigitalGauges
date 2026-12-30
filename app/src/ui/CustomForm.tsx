import { useMemo, useState } from 'react'
import { IDEAS, MAX_CUSTOM_NAME, MAX_UNIT, customError, customName, newCustomId, readCustom, type CustomReading } from '../gauge/custom.ts'
import { defaultReading, defaultScene, type Scene } from '../gauge/scene.ts'
import { Choice, NumberField, Switch } from './fields.tsx'
import { Sheet } from './Sheet.tsx'
import { Thumb } from './Thumb.tsx'

/** Where a new reading comes from. */
export type From = 'sensor' | 'message'

const BLANK: Omit<CustomReading, 'id'> = { name: '', unit: '', min: 0, max: 100, decimals: 0, warnHigh: null, warnLow: null }

/** Makes a reading, or changes one. */
export function CustomForm({ start, askFrom, usedBy, onSave, onDelete, onClose }: {
  start?: CustomReading
  /** Only a gauge's own page can say where it comes from. */
  askFrom: boolean
  /** Names of the faces that show it. */
  usedBy: string[]
  onSave: (c: CustomReading, from: From) => void; onDelete?: () => void; onClose: () => void
}) {
  const [c, setC] = useState(start ?? BLANK)
  const [from, setFrom] = useState<From>('sensor')
  const [deleting, setDeleting] = useState(false)
  const set = (patch: Partial<CustomReading>) => setC((old) => ({ ...old, ...patch }))
  const field = (key: 'min' | 'max' | 'warnHigh' | 'warnLow') => (v: number) => { set({ [key]: v }); return null }
  const error = customError(c)
  const step = Math.max(10 ** -c.decimals, 10 ** Math.floor(Math.log10(Math.max(1e-6, c.max - c.min)) - 1))
  const newUnit = !!start && customName(c.unit, MAX_UNIT) !== start.unit

  // The last settings that worked stay in the picture while a number is being changed.
  const [good, setGood] = useState<Omit<CustomReading, 'id'>>(start ?? { ...BLANK, name: 'My reading' })
  const now = error && customError({ ...c, name: c.name || 'My reading' }) ? good : { ...c, name: customName(c.name) || 'My reading' }
  if (now !== good && JSON.stringify(now) !== JSON.stringify(good)) setGood(now)
  const scene = useMemo<Scene>(() => ({ ...defaultScene(), single: defaultReading('x_0', { ...good, id: 'x_0' }) }), [good])

  return (
    <Sheet title={start ? 'Change this reading' : 'Make your own reading'} onClose={onClose}>
      <div className="custom-look"><Thumb scene={scene} theme="day" image={null} /></div>
      {!start && <div className="buttons" role="group" aria-label="Start from an example">
        {IDEAS.map((x) => <button key={x.name} className="btn" onClick={() => setC(x)}>{x.name}</button>)}
      </div>}
      <div>
        <div className="field">
          <label htmlFor="custom-name">Name</label>
          <input id="custom-name" value={c.name} maxLength={MAX_CUSTOM_NAME} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="custom-unit">Unit, such as °F or PSI</label>
          <input id="custom-unit" value={c.unit} maxLength={MAX_UNIT} autoComplete="off" onChange={(e) => set({ unit: e.target.value })} />
        </div>
        <NumberField label="Lowest" value={c.min} step={step} onCommit={field('min')} />
        <NumberField label="Highest" value={c.max} step={step} onCommit={field('max')} />
        <Choice label="Decimals" value={String(c.decimals)} options={['0', '1', '2'].map((v) => ({ value: v, label: v }))} onChange={(v) => set({ decimals: Number(v) })} />
        {(['warnLow', 'warnHigh'] as const).map((key) => {
          const low = key === 'warnLow', v = c[key]
          return <div key={key}>
            <Switch label={`Warn when ${low ? 'low' : 'high'}`} checked={v !== null}
              onChange={(on) => set({ [key]: on ? Number((c.min + (c.max - c.min) * (low ? 0.15 : 0.85)).toFixed(c.decimals)) : null })} />
            {v !== null && <NumberField label={low ? 'At or below' : 'At or above'} value={v} step={step} onCommit={field(key)} />}
          </div>
        })}
        {askFrom && <Choice label="It comes from" value={from} onChange={setFrom} options={[{ value: 'sensor', label: 'A sensor' }, { value: 'message', label: 'The car' }]} />}
      </div>
      {askFrom && <p className="hint">{from === 'sensor' ? 'A sensor you add, with a 0-5 V output. Next, you enter what its volts mean.'
        : "A value in the messages your car's computers send each other. Next, you enter which message and where in it. You need a list for your exact car."}</p>}
      {!start && !askFrom && <p className="hint">Afterward, say where it comes from: open Gauges, then your gauge, then its sensors.</p>}
      {start && <p className="hint">{newUnit ? 'With another unit, the faces that show it start over with this range, and its volts or car message have to be entered again on every gauge.'
        : 'Faces you already made keep their own range and warnings.'}</p>}
      {error && c.name && <p className="error" role="alert">{error}</p>}
      <button className="big" disabled={!!error} onClick={() => onSave(readCustom(c, start && !newUnit ? start.id : newCustomId())!, from)}>
        {start ? 'Save' : 'Make it'}
      </button>
      {start && onDelete && (usedBy.length ? <p className="hint">To delete it, first remove it from {usedBy.map((n) => `"${n}"`).join(', ')}.</p>
        : <div className="buttons">{deleting ? <>
          <button className="btn" onClick={() => setDeleting(false)}>Keep it</button>
          <button className="btn danger" onClick={onDelete}>Delete it</button>
        </> : <button className="btn" onClick={() => setDeleting(true)}>Delete this reading</button>}</div>)}
    </Sheet>
  )
}
