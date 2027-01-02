import { useState, type ReactNode } from 'react'
import { formatValue } from '../gauge/layout.ts'
import { MAX_CUSTOM, type CustomReading } from '../gauge/custom.ts'
import { SOURCES, getUnit, isCustom, sourceOf, type Shows, type SourceId } from '../gauge/sources.ts'
import {
  MAX_POINTS, OUTSIDE_AIR, SENSOR_SOURCES, addMessage, addSensor, curveAt, customFull, messagesFull, removeSource, setObd, freeInputs, getPreset, inputName, isPressure, klineOn, moveInput, packSetup, pointsError, presetsFor, readingAt,
  sensorProblems, setupTooBig, toBase, toShown, unpackSetup, voltsFor, whereFrom, withPreset, zeroFrom, type CarSetup, type CurvePoint, type Sensor,
} from '../sensors/setup.ts'
import { Curve } from './Curve.tsx'
import type { From } from './CustomForm.tsx'
import { MessageEditor } from './MessageEditor.tsx'
import { Choice, FileButton, NumberField, Range, Section, SelectField, Switch } from './fields.tsx'
import { readTextFile, saveTextFile } from './files.ts'

const FILE = 'Car sensors.json'
const tidy = (v: number, digits = 3) => Number(v.toFixed(digits)) + 0

/** What the gauge would show, in the chosen unit. */
function shownText(s: Sensor, volts: number): string {
  const v = readingAt(s, volts)
  if (v === null) return 'No data'
  const u = getUnit(sourceOf(s), s.unit)
  return `${formatValue(toShown(s, v), Math.max(1, u.decimals))} ${u.id === 'afr' ? 'AFR' : u.label}`
}

export function Sensors({ name, setup, setSetup, saved, focus, onTry, customs, onCustom, onFind, tooOld, children }: {
  name: string; setup: CarSetup; setSetup: (make: (s: CarSetup) => CarSetup) => void; saved: boolean
  /** The sensor to open first. */
  focus?: SourceId
  /** Hears where the simulated voltage is, from 0 to 1. */
  onTry?: (share: number) => void; children?: ReactNode
  /** The readings the user made up. */
  customs: CustomReading[]
  /** Changes one, or makes a new one and hears where it comes from. */
  onCustom: (c?: CustomReading, made?: (c: CustomReading, from: From) => void) => void
  /** Opens the search in the car's messages. */
  onFind: (what?: Shows) => void
  /** Why the connected gauge cannot take this setup. */
  tooOld: string | null
}) {
  const [open, setOpen] = useState<SourceId | null>((setup.sensors.find((s) => s.source === focus) ?? setup.sensors[0])?.source ?? null)
  const [removed, setRemoved] = useState<CarSetup | null>(null)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const sensor = setup.sensors.find((s) => s.source === open) ?? null
  const message = setup.messages.find((m) => m.source === open) ?? null
  const missing = SENSOR_SOURCES.filter((id) => ![...setup.sensors, ...setup.messages].some((s) => s.source === id))
  const change = (next: Sensor) => {
    setRemoved(null)
    setSetup((all) => ({ ...all, sensors: all.sensors.map((s) => (s.source === next.source ? next : s)) }))
  }
  const addCustom = (c: CustomReading, from: From) => {
    setRemoved(null)
    setNote(null)
    setSetup((all) => (from === 'sensor' ? addSensor(all, c.id, c) : addMessage(all, c)))
    setOpen(c.id)
  }
  const removeOpen = () => {
    if (!open) return
    setRemoved(setup)
    const next = removeSource(setup, open)
    setSetup((all) => removeSource(all, open))
    setOpen(next.sensors[0]?.source ?? next.messages[0]?.source ?? null)
  }
  const openFile = async (file: File) => {
    try {
      const next = unpackSetup(await readTextFile(file))
      setRemoved(setup)
      setSetup(() => next)
      setOpen(next.sensors[0]?.source ?? null)
      setNote({ text: 'Opened the setup from the file.', bad: false })
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true })
    }
  }

  return (
    <main className="page with-bar">
      {children}
      <Section title="Added sensors" tour="sensor-list">
        <p className="hint">What is wired to {name}, and what each voltage means. Every gauge has its own, and changing faces never changes it.</p>
        {!saved && <p className="error" role="alert">This setup could not be saved in the browser. Save it to a file below.</p>}
        {setup.sensors.length > 0 && <div className="buttons" role="group" aria-label="Sensor to edit">
          {setup.sensors.map((s) => <button key={s.source} className="btn" aria-pressed={s.source === open} onClick={() => setOpen(s.source)}>{sourceOf(s).name}</button>)}
        </div>}
        {missing.length > 0 && <>
          <h3>Add a sensor</h3>
          <div className="buttons">
            {missing.map((id) => <button key={id} className="btn" disabled={!freeInputs(setup, id).length}
              onClick={() => { setRemoved(null); setNote(null); setSetup((all) => addSensor(all, id)); setOpen(id) }}>{sourceOf({ source: id }).name}</button>)}
          </div>
        </>}
        {removed && <div className="buttons">
          <button className="btn" onClick={() => { setSetup(() => removed); setRemoved(null); setNote(null) }}>Undo that change</button>
        </div>}
        {missing.length > 0 && <p className="hint">Temperature and fuel level sensors must have a 0-5 V output. Ones with two wires need a matching resistor that the gauge does not have yet.</p>}
        {tooOld && <p className="error" role="alert">{tooOld}</p>}
      </Section>

      <Section title="Your own readings">
        <p className="hint">Show anything else you have a sensor or a car message for. You choose its name, unit and range.</p>
        {customs.length > 0 && <ul className="on-gauge">
          {customs.map((c) => {
            const from = whereFrom(setup, c.id), isSet = from !== 'Nothing yet'
            return <li key={c.id}>
              <span>{c.name}{c.unit && `, ${c.unit}`}<small>{isSet ? from : 'Not on this gauge yet. Add it from:'}</small></span>
              <div className="buttons">
                {isSet ? <button className="btn" aria-pressed={open === c.id} aria-label={`Set up ${c.name}`} onClick={() => setOpen(c.id)}>Set up</button> : <>
                  <button className="btn" aria-label={`${c.name} from a sensor`} disabled={customFull(setup) || !freeInputs(setup, c.id).length} onClick={() => addCustom(c, 'sensor')}>A sensor</button>
                  <button className="btn" aria-label={`${c.name} from the car`} disabled={customFull(setup) || messagesFull(setup)} onClick={() => addCustom(c, 'message')}>The car</button>
                </>}
                <button className="btn" aria-label={`Change ${c.name}`} onClick={() => onCustom(c)}>Change</button>
              </div>
            </li>
          })}
        </ul>}
        {customFull(setup) && <p className="hint">This gauge has all {MAX_CUSTOM} of your own readings it can take.</p>}
        <div className="buttons"><button className="btn main" onClick={() => onCustom(undefined, addCustom)}>Make your own reading</button></div>
      </Section>

      {sensor && <SensorEditor key={`${sensor.source}`} s={sensor} setup={setup} change={change} onTry={onTry}
        remove={removeOpen} />}
      {message && <MessageEditor key={`${message.source}/${message.id}/${message.byte}`} m={message} remove={removeOpen} onFind={() => onFind({ source: message.source, custom: message.custom })}
        change={(next) => { setRemoved(null); setSetup((all) => ({ ...all, messages: all.messages.map((m) => (m.source === next.source ? next : m)) })) }} />}

      <Section title="Readings from the car" tour="car">
        <div data-pick="obd"><Switch label="Use the car's OBD2 port" checked={setup.car === 'obd'} onChange={(on) => setSetup((all) => setObd(all, on))} /></div>
        <p className="hint">The gauge asks the car which readings it offers, and only ever reads. A sensor you added wins over the car. Works on most US cars from 2008 on.</p>
        {klineOn(setup) && <p className="hint">This gauge reads an older car over K-line, set up with the gauge tool. That stays on when you save here. Most gauges cannot use the OBD2 switch above or search the car's messages at the same time.</p>}
        <div className="buttons"><button className="btn main" onClick={() => onFind()}>Find a reading in your car</button></div>
        <p className="hint">For readings that never reach the OBD2 port, such as fuel level in many older cars. The app helps you search the car's own messages.</p>
        {setup.messages.some((m) => !m.custom) && <div className="buttons" role="group" aria-label="Found in the car">
          {setup.messages.filter((m) => !m.custom).map((m) => <button key={m.source} className="btn" aria-pressed={open === m.source} onClick={() => setOpen(m.source)}>{sourceOf(m).name}, found</button>)}
        </div>}
        <dl className="from">
          {[...SOURCES, ...customs.map((c) => sourceOf({ source: c.id, custom: c }))].map((s) => <div key={s.id}><dt>{s.name}</dt><dd>{whereFrom(setup, s.id)}</dd></div>)}
        </dl>
      </Section>

      <Section title="Setup file" tour="rest">
        <div className="buttons">
          <button className="btn" onClick={() => { saveTextFile(FILE, packSetup(setup)); setNote({ text: `Saved as ${FILE}. Look in your downloads.`, bad: false }) }}>Save to a file</button>
          <FileButton accept="" onFile={openFile}>Open a file</FileButton>
        </div>
        {note && <p className={note.bad ? 'error' : 'hint'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}
        {setupTooBig(setup) && <p className="error" role="alert">This setup is too big for the gauge. Use fewer points or fewer readings.</p>}
        <p className="hint">A backup, and a way to copy the setup to another gauge or device.</p>
      </Section>
    </main>
  )
}

function SensorEditor({ s, setup, change, remove, onTry }: { onTry?: (share: number) => void; s: Sensor; setup: CarSetup; change: (s: Sensor) => void; remove: () => void }) {
  const source = sourceOf(s)
  const preset = getPreset(s.preset)
  const top = s.source === 'battery' ? 20 : 5
  const [volts, setVolts] = useState(s.source === 'battery' ? 12.6 : 2.5)
  const problems = sensorProblems(s)
  const unit = getUnit(source, s.unit)
  const unitName = unit.id === 'afr' ? 'AFR' : unit.label
  const rest = voltsFor(s.points, s.zero)

  return <>
    <Section title={source.name} tour="sensor-kind">
      <div>
        <SelectField pick="sensor-pick" label="Sensor" value={s.preset} onChange={(id) => change(withPreset(s, id))}
          options={[...presetsFor(s.source).map((p) => ({ value: p.id, label: p.name })), { value: 'own', label: 'My own sensor' }]} />
        <SelectField label="Wired to input" value={String(s.input)} onChange={(v) => change(moveInput(s, Number(v)))}
          options={[...new Set([s.input, ...freeInputs(setup, s.source, s)])].sort((a, b) => a - b).map((i) => ({ value: String(i), label: inputName(i) }))} />
        {source.units.length > 1 && <Choice label="Unit" value={s.unit} onChange={(v) => change({ ...s, unit: v })}
          options={source.units.map((u) => ({ value: u.id, label: u.id === 'afr' ? 'AFR' : u.id === 'lambda' ? 'Lambda' : u.label }))} />}
      </div>
      <p className="hint">{preset ? preset.note : s.source === 'fuel_level' ? 'Needs a sensor that sends 0-5 V. Most cars\' own fuel senders change resistance instead and do not fit this input. Try OBD2 first.' : 'Enter the values from its listing or datasheet, or ones you measured with a trusted gauge.'}</p>
      {problems.length > 0 && <ul className="warnings">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
    </Section>

    <Section title="Try it" tour="try">
      <p className="hint">A preview in the app only. It does not move the real gauge.</p>
      <div className="try">
        <div className="sim-head">
          <label htmlFor="volts">Simulated voltage</label>
          <output htmlFor="volts">{volts.toFixed(2)} V</output>
        </div>
        <Range id="volts" data-pick="volts" min={0} max={top} step={0.01} value={volts} onChange={(e) => { setVolts(e.target.valueAsNumber); onTry?.(e.target.valueAsNumber / top) }} />
        <p className="reads" role="status"><span>The gauge would show</span> <strong>{shownText(s, volts)}</strong></p>
        <Curve sensor={s} volts={volts} top={top} onVolts={setVolts} />
        <p className="hint">{volts < s.minVolts || volts > s.maxVolts ? 'This voltage is outside the healthy range, so the gauge would treat the sensor as failed.'
          : `Voltage across, ${unitName} up.${s.absolute ? ' Below zero is vacuum.' : ''}`}</p>
      </div>
    </Section>

    <Section title="What the volts mean" tour="rest">
      <Points s={s} unitName={unitName} locked={!!preset} change={change} />
      {s.source === 'boost' && !preset && <Switch label="Counts from full vacuum" checked={s.absolute}
        onChange={(absolute) => change({ ...s, absolute, zero: absolute ? OUTSIDE_AIR : 0 })} />}
      {s.source === 'boost' && !preset && <p className="hint">Also called an absolute or MAP sensor. With the engine off it reads about 14.7 psi, not 0. The gauge takes that off.</p>}
    </Section>

    <Section title="Fine tuning" tour="rest">
      <div>
        {isPressure(s.source) && rest !== null && <NumberField label="Engine-off volts" value={tidy(rest, 3)} step={0.01} onCommit={(v) => {
          const r = zeroFrom(s, v)
          if ('error' in r) return r.error
          change(r.sensor)
          return null
        }} />}
        <NumberField label="Lowest volts" value={s.minVolts} step={0.05} onCommit={(v) => {
          if (v < 0 || v >= s.maxVolts) return `Choose a number from 0 to below ${s.maxVolts}.`
          change({ ...s, minVolts: v })
          return null
        }} />
        <NumberField label="Highest volts" value={s.maxVolts} step={0.05} onCommit={(v) => {
          if (v <= s.minVolts || v > top + 0.5) return `Choose a number above ${s.minVolts}, up to ${top + 0.5}.`
          change({ ...s, maxVolts: v })
          return null
        }} />
        <Choice label="Response" value={s.smoothMs <= 20 ? 'quick' : s.smoothMs >= 200 ? 'steady' : 'normal'}
          onChange={(v) => change({ ...s, smoothMs: { quick: 20, normal: 50, steady: 200 }[v] })}
          options={[{ value: 'quick', label: 'Quick' }, { value: 'normal', label: 'Normal' }, { value: 'steady', label: 'Steady' }]} />
        {(isPressure(s.source) || isCustom(s.source)) && !preset && <Switch label="Output follows the 5 V supply" checked={s.ratiometric} onChange={(ratiometric) => change({ ...s, ratiometric })} />}
      </div>
      <p className="hint">{isPressure(s.source) ? `Measure the sensor's voltage with the engine off and no pressure, and enter it above. It corrects a small offset. ` : ''}Below the lowest or above the highest volts, the gauge shows no data instead of a wrong number.</p>
      <div className="buttons"><button className="btn" onClick={remove}>Remove this sensor</button></div>
    </Section>
  </>
}

function Points({ s, unitName, locked, change }: { s: Sensor; unitName: string; locked: boolean; change: (s: Sensor) => void }) {
  const [way, setWay] = useState<'points' | 'formula'>('points')
  const set = (points: CurvePoint[]): string | null => {
    const error = pointsError(points)
    // New values make an old resting value meaningless.
    if (!error) change({ ...s, points, example: false, zero: s.absolute ? OUTSIDE_AIR : 0 })
    return error
  }
  const digits = s.source === 'lambda' ? 3 : 2
  const value = (p: CurvePoint) => tidy(toShown(s, p[1]), digits)

  if (locked) return <>
    <table className="points">
      <thead><tr><th>Volts</th><th>{unitName}{s.absolute ? ', from full vacuum' : ''}</th></tr></thead>
      <tbody>{s.points.map((p, i) => <tr key={i}><td>{tidy(p[0])}</td><td>{value(p)}</td></tr>)}</tbody>
    </table>
    <div className="buttons"><button className="btn" onClick={() => change({ ...s, preset: 'own' })}>Change these values</button></div>
  </>

  // A formula is the same thing as two points on a straight line.
  const [a, b] = [curveAt(s.points, 0), curveAt(s.points, 5)].map((v) => toShown(s, v))
  const line = (times: number, plus: number) => set([[0, toBase(s, plus)], [5, toBase(s, times * 5 + plus)]])
  return <>
    <Choice label="Enter as" value={way} onChange={setWay} options={[{ value: 'points', label: 'Points' }, { value: 'formula', label: 'Formula' }]} />
    {way === 'formula' ? (s.points.length > 2 ? <p className="hint">This sensor has more than two points, so it is not one formula. Remove points to use a formula.</p> : <div>
      <NumberField label="Volts times" value={tidy((b - a) / 5, 4)} step={0.1} onCommit={(v) => line(v, a)} />
      <NumberField label="Then add" value={tidy(a, 4)} step={0.1} onCommit={(v) => line((b - a) / 5, v)} />
      <p className="hint">{unitName} = volts × {tidy((b - a) / 5, 4)} {a < 0 ? '−' : '+'} {Math.abs(tidy(a, 4))}</p>
    </div>) : <>
      {s.points.map((p, i) => (
        <fieldset key={`${i}/${s.points.length}`} className="point">
          <legend>Point {i + 1}</legend>
          <NumberField label="Volts" value={tidy(p[0])} step={0.1} onCommit={(v) => set(s.points.map((q, j) => (j === i ? [v, q[1]] : q)))} />
          <NumberField label={unitName} value={value(p)} step={s.source === 'lambda' ? 0.1 : 1} onCommit={(v) => set(s.points.map((q, j) => (j === i ? [q[0], toBase(s, v)] : q)))} />
          {s.points.length > 2 && <button className="btn" onClick={() => set(s.points.filter((_, j) => j !== i))}>Remove point {i + 1}</button>}
        </fieldset>
      ))}
      <div className="buttons">
        <button className="btn" disabled={s.points.length >= MAX_POINTS} onClick={() => {
          // Halve the widest gap, on the line, so nothing changes until it is edited.
          const gaps = s.points.slice(1).map((p, i) => p[0] - s.points[i][0])
          const at = gaps.indexOf(Math.max(...gaps))
          const v = tidy(s.points[at][0] + gaps[at] / 2, 2)
          const next = [...s.points]
          next.splice(at + 1, 0, [v, curveAt(s.points, v)])
          change({ ...s, points: next })
        }}>Add a point</button>
      </div>
      <p className="hint">Two points are enough for a sensor that follows a straight line, and most do. Add more if yours bends{s.absolute ? '. Count pressure from full vacuum, so outside air is about 14.7 psi' : ''}.</p>
    </>}
  </>
}
