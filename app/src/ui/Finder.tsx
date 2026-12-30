import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { demo } from '../demo/demo.ts'
import { CarDash } from '../demo/PretendScreen.tsx'
import { newCustomId, type CustomReading } from '../gauge/custom.ts'
import { formatValue } from '../gauge/layout.ts'
import { getUnit, nameInText, sourceOf, type Shows, type SourceId, type Unit } from '../gauge/sources.ts'
import type { Owned } from '../link/owned.ts'
import { CARS } from '../sensors/cars.ts'
import { Listener, find, valueNow, type Found, type Kind, type Moment } from '../sensors/finder.ts'
import { emptySetup, putMessage, roomFor, type CarSetup } from '../sensors/setup.ts'
import { Choice, NumberField, SelectField } from './fields.tsx'
import { Sheet } from './Sheet.tsx'
import type { Gauge } from './useGauge.ts'

type Step = 'pick' | 'safety' | 'hear' | 'known' | 'guide' | 'results'
const SECONDS = 8
const USUAL: SourceId[] = ['fuel_level', 'rpm', 'speed', 'coolant_temp', 'oil_temp']
const KEY = 'gauge-studio.finder'
/** Recordings wait for the next fill-up, but not forever. */
const KEEP_MS = 60 * 24 * 3600_000

interface Saved { gauge: string; source: string; moments: Moment[] }
const readSaved = (): Saved[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((s) => Array.isArray(s?.moments)) : [] } catch { return [] } }
const save = (gauge: string, source: string, moments: Moment[]) => {
  const rest = readSaved().filter((s) => s.gauge !== gauge || s.source !== source)
  try { localStorage.setItem(KEY, JSON.stringify(moments.length ? [...rest, { gauge, source, moments }].slice(-3) : rest)) } catch { /* it lasts until the page closes */ }
}

const isSwitch = (s: Shows) => !!s.custom && s.custom.min === 0 && s.custom.max === 1 && s.custom.decimals === 0 && !s.custom.unit
const kindOf = (s: Shows): Kind => isSwitch(s) ? 'switch' : s.source === 'rpm' || s.source === 'speed' ? 'zero' : s.source === 'coolant_temp' || s.source === 'oil_temp' ? 'temperature' : 'level'

interface Ask { title: string; text: string; /** What to put in the box at first, in the unit on screen. */ start?: number }
/** What to do for each recording. The last one repeats. */
function asks(s: Shows, unit: Unit): Ask[] {
  const f = unit.id === 'f'
  if (isSwitch(s)) return ['Off', 'On', 'Off again', 'On again'].map((title, i) => ({ title, text: i % 2 ? 'Switch it on, and leave it on.' : 'Switch it off, and leave it off.', start: i % 2 }))
  if (s.source === 'rpm') return [
    { title: 'Let the engine idle', text: 'Park outside, out of gear, with the handbrake on. Start the engine and leave the pedal alone.', start: 800 },
    { title: 'Hold it higher', text: 'Press the pedal gently and hold the engine as still as you can at the number below.', start: 2500 },
    { title: 'Let it idle again', text: 'Take your foot off the pedal.', start: 800 }]
  if (s.source === 'speed') return [
    { title: 'Stand still', text: 'Switch the ignition on and do not move.', start: 0 },
    { title: 'Drive at a steady speed', text: 'A passenger has to hold the phone. The driver keeps the same speed until it is done.', start: unit.id === 'mph' ? 30 : 50 },
    { title: 'Now another speed', text: 'A good deal faster or slower than before. A passenger holds the phone.', start: unit.id === 'mph' ? 50 : 80 }]
  if (s.source === 'fuel_level') return [
    { title: 'What does the fuel gauge show now?', text: 'Best when it is low. Switch the ignition on and wait until the needle rests.' },
    { title: 'Now fill up', text: 'This is remembered, so you can close the app. Come back here after filling up, switch the ignition on, and wait until the needle rests.', start: 100 }]
  if (kindOf(s) === 'temperature') return [
    { title: 'Start with a cold engine', text: 'Best in the morning. Switch the ignition on. A cold engine is about as warm as the air outside.', start: f ? 65 : 18 },
    { title: 'Now warm it up', text: `Drive until the needle has rested for a few minutes. With only a needle, the middle is usually about ${f ? '195 °F' : '90 °C'}. This is remembered, so you can close the app meanwhile.`, start: f ? 195 : 90 }]
  return [{ title: 'What does it show now?', text: 'Look at the car or a tool that shows this reading, and type what it says.' },
    { title: 'Now change it', text: 'As much as you safely can. Wait until it rests, and type what it shows now.' },
    { title: 'Once more', text: 'Change it back, or to something else again.' }]
}

/** Helps to find a reading in the messages of the car, without knowing anything about it. */
export function Finder({ gauge, mine, setSetup, customs, first, onNewCustom, onMakeCustom, onConnect, onClose }: {
  gauge: Gauge; mine: Owned; setSetup: (make: (s: CarSetup) => CarSetup) => void
  customs: CustomReading[]
  /** What to look for, if that is clear already. */
  first?: Shows
  /** Adds a reading to the user's own ones. */
  onNewCustom: (c: CustomReading) => void
  /** Opens the form for one. */
  onMakeCustom: (made: (c: CustomReading) => void) => void
  onConnect: () => void; onClose: () => void
}) {
  // The gauge gets another setup while it listens. This is the one to go back to.
  const [before] = useState(mine.setup ?? emptySetup())
  const [target, setTarget] = useState<Shows | null>(first ?? null)
  const [step, setStep] = useState<Step>('pick')
  const [car, setCar] = useState('')
  const [wired, setWired] = useState<'port' | 'wires'>('port')
  const [switchName, setSwitchName] = useState('')
  const [unitId, setUnitId] = useState<string | null>(null)
  const [moments, setMoments] = useState<Moment[]>([])
  const [now, setNow] = useState({ heard: 0, state: '', kbps: 0, since: 0 })
  const [tank, setTank] = useState(55)
  const [recording, setRecording] = useState<{ value: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const ear = useRef(new Listener())
  const changed = useRef(false)
  const here = gauge.here?.id === mine.id
  const source = target && sourceOf(target)
  const unit = source && getUnit(source, unitId ?? source.units[0].id)
  const kind = target ? kindOf(target) : 'level'
  const listening = here && ['hear', 'known', 'guide', 'results'].includes(step)

  // Collects messages, and refreshes the numbers on screen a few times a second.
  const { hear } = gauge
  const [since, setSince] = useState(0)
  useEffect(() => {
    if (!listening || gauge.busy) return
    const live = { state: '', kbps: 0 }, start = Date.now()
    const stop = hear((line) => {
      if (line.startsWith('@MSG ')) return ear.current.line(line)
      if (!line.startsWith('@LIVE ')) return
      try { const { can } = JSON.parse(line.slice(6)); live.state = String(can?.state ?? ''); live.kbps = Number(can?.kbps) || 0 } catch { /* the next one comes soon */ }
    }, () => ear.current.now.size < 3)
    const show = setInterval(() => setNow({ heard: ear.current.now.size, ...live, since: Date.now() - start }), 300)
    return () => { stop(); clearInterval(show) }
  }, [listening, gauge.busy, hear, since])

  useEffect(() => {
    if (!recording) return
    const done = setTimeout(() => {
      setMoments((all) => { const next = [...all, ear.current.stop(recording.value)]; if (target) save(mine.id, target.source, next); return next })
      setRecording(null)
    }, SECONDS * 1000)
    return () => clearTimeout(done)
  }, [recording, target, mine.id])

  const found = useMemo(() => (step === 'results' ? find(kind, moments) : []), [step, kind, moments])
  const known = useMemo((): Found[] => {
    const c = CARS.find((x) => x.id === car)
    return !c || !target ? [] : c.places.filter((p) => p.source === target.source).map((p) => ({ place: p.place, scale: p.liters ? 100 / tank : p.scale, offset: p.offset, sure: 0.5, gave: [] }))
  }, [car, target, tank])
  // One that is not on this car's wires, or gives nonsense, is not worth asking about.
  const max = CARS.find((x) => x.id === car)?.places.find((p) => p.source === target?.source)?.max ?? 0
  const likely = known.filter((k) => { const v = valueNow(k, ear.current); return v !== null && v >= -60 && v <= max * (target?.source === 'fuel_level' ? 100 / tank : 1) })

  const pick = (s: Shows) => {
    setTarget(s)
    setUnitId(null)
    const old = readSaved().find((x) => x.gauge === mine.id && x.source === s.source)
    setMoments(old && old.moments.length && Date.now() - old.moments[0].at < KEEP_MS ? old.moments : [])
  }
  useEffect(() => { if (first) pick(first) }, []) // Only when it opens.

  const listen = async () => {
    ear.current = new Listener()
    // Every reading from the car waits while it listens. It never sends anything in this mode.
    const ok = await gauge.putSetup({ ...before, car: 'listen' }, 'Setting the gauge to listen. It goes dark for a moment.', null)
    if (!ok) return
    changed.current = true
    setSince(Date.now())
    setStep('hear')
  }
  const close = () => {
    onClose()
    if (changed.current && gauge.info && here) void gauge.putSetup(before, 'Putting the sensors back as they were.', null)
  }
  const use = async (f: Found) => {
    if (!target) return
    setSaving(true)
    // Asking over OBD2 is only right at the OBD2 port.
    const mode = before.car === 'obd' && wired === 'port' ? 'obd' as const : 'listen' as const
    const next = { ...putMessage(before, target, f.place, f.scale, f.offset), car: mode }
    const ok = await gauge.putSetup(next, 'Saving where to find it. The gauge goes dark for a moment.', `${sourceOf(target).name} now comes from the car's own messages. You can put it on any face.`)
    setSaving(false)
    if (!ok) return
    changed.current = false
    save(mine.id, target.source, [])
    setSetup(() => next)
    onClose()
  }

  const show = (base: number | null) => base === null || !unit ? 'No data' : isSwitch(target!) ? (base > 0.5 ? 'On' : 'Off')
    : `${formatValue(base * unit.scale + unit.offset, target!.custom ? unit.decimals : target!.source === 'fuel_level' ? 0 : unit.decimals)} ${unit.id === 'rpm' ? 'rpm' : unit.label}`.trim()
  const page = (title: string, body: ReactNode) => <Sheet title={title} onClose={close}>{body}{gauge.note?.bad && <p className="error" role="alert">{gauge.note.text}</p>}
    {demo && listening && <CarDash g={demo.shown} />}</Sheet>

  if (step === 'pick' || !target || !source || !unit) {
    const full = target && !roomFor(before, target)
    return page('Find a reading in your car', <>
      <p>Your car's computers send each other messages all the time. Many hold readings that never reach the OBD2 port. The app compares them with your dash until it knows where yours is.</p>
      <h3>What are you looking for?</h3>
      <div className="buttons" role="group" aria-label="What are you looking for?">
        {[...USUAL.map((id): Shows => ({ source: id })), ...customs.map((c): Shows => ({ source: c.id, custom: c }))].map((s) =>
          <button key={s.source} className="btn" aria-pressed={target?.source === s.source} onClick={() => pick(s)}>{sourceOf(s).name}</button>)}
        <button className="btn" onClick={() => onMakeCustom((c) => pick({ source: c.id, custom: c }))}>Something else...</button>
      </div>
      <details className="more">
        <summary>Something that is on or off</summary>
        <div className="rename">
          <input aria-label="Name, such as Lights" placeholder="Such as Lights" value={switchName} maxLength={24} autoComplete="off" onChange={(e) => setSwitchName(e.target.value)} />
          <button className="btn main" disabled={!switchName.trim()} onClick={() => {
            const c: CustomReading = { id: newCustomId(), name: switchName.trim(), unit: '', min: 0, max: 1, decimals: 0, warnHigh: null, warnLow: null }
            onNewCustom(c)
            pick({ source: c.id, custom: c })
            setSwitchName('')
          }}>Add</button>
        </div>
        <p className="hint">Lights, doors or the handbrake. A face shows it as 1 or 0, and can change color with it.</p>
      </details>
      {target && <div>
        <SelectField label="Your car" value={car} options={[{ value: '', label: 'Another car' }, ...CARS.map((c) => ({ value: c.id, label: c.name }))]} onChange={setCar} />
        <SelectField label="Gauge is wired to" value={wired} options={[{ value: 'port', label: 'The OBD2 port' }, { value: 'wires', label: "The car's own wires" }]} onChange={(v) => setWired(v as typeof wired)} />
        {source && source.units.length > 1 && <Choice label="Your dash shows" value={unit!.id} options={source.units.map((u) => ({ value: u.id, label: u.label }))} onChange={setUnitId} />}
      </div>}
      {full && <p className="error" role="alert">This gauge has all the car readings it can take. Remove one first.</p>}
      <button className="big" disabled={!target || !!full} onClick={() => setStep('safety')}>Continue</button>
    </>)
  }

  if (step === 'safety') {
    const old = here && !gauge.info!.extras?.includes('canbits')
    return page('Before you listen', <>
      <ul className="steps">
        <li>The gauge only listens. It never sends anything to the car while it does.</li>
        {wired === 'wires' ? <>
          <li>Connecting to a car's wires is at your own risk. If you are not sure which wires to use, ask someone who is.</li>
          <li>Connect with the car parked and the ignition off. Use short, twisted wires, and no 120 ohm resistor.</li>
        </> : <li>Many cars from before 2008 have no messages at the OBD2 port. Their messages run on wires behind the dash.</li>}
        <li>Some slower networks in cars use other voltages. This gauge cannot hear those, and the app will tell you if it hears nothing.</li>
        <li>Never use the phone while you drive.</li>
      </ul>
      {!here ? <button className="big" onClick={onConnect}>Connect {mine.name}</button>
        : old ? <p className="error" role="alert">This needs gauge program 1.6.0 or newer. Update the gauge program first.</p>
          : <><p>Now switch the ignition on.</p><button className="big" disabled={gauge.busy} onClick={listen}>{gauge.busy ? 'One moment...' : 'Start listening'}</button></>}
    </>)
  }
  if (!here) return page('The gauge is not connected', <><p>What you recorded is kept.</p><button className="big" onClick={() => { setStep('safety'); onConnect() }}>Connect {mine.name}</button></>)

  if (step === 'hear') {
    const ready = now.heard >= 3 && now.since > 2500, late = !ready && now.since > 15000
    return page('Listening to your car', <>
      <p className="heard" role="status"><strong>{now.heard}</strong> different messages{now.kbps ? `, at ${now.kbps} kbit/s` : ''}</p>
      {!ready && !late && <p className="hint">Trying the speeds cars use. This takes a few seconds.</p>}
      {late && <>
        <p>{now.state === 'unknown-bus' ? 'Something is there, but the gauge cannot understand it.' : 'The gauge hears nothing yet.'}</p>
        <ul className="steps">
          <li>Is the ignition on? Start the engine if you can.</li>
          <li>Try swapping the two wires, CAN high and CAN low.</li>
          {wired === 'port' ? <li>This car may have no messages at the OBD2 port. Many older ones only have them behind the dash.</li> : <li>These may be the wires of a slower network that this gauge cannot hear. Try the ones to the engine computer.</li>}
        </ul>
        <button className="btn" disabled={gauge.busy} onClick={listen}>Try again</button>
      </>}
      <button className="big" disabled={!ready} onClick={() => setStep(likely.length ? 'known' : 'guide')}>Continue</button>
    </>)
  }

  if (step === 'known' && likely.length) return page('Try this first', <>
    <p>A list for closely related cars says where {nameInText(source)} should be. Nobody has checked it for your exact car, so compare it with your dash.</p>
    {target.source === 'fuel_level' && <div><NumberField label="Your tank, in liters" value={tank} step={1} onCommit={(v) => { if (v < 10 || v > 200) return 'Choose a number from 10 to 200.'; setTank(v); return null }} /></div>}
    {target.source === 'fuel_level' && <p className="hint">Your owner's manual says how large it is. One US gallon is 3.785 liters.</p>}
    <ul className="matches">{likely.map((k, i) => <li key={i}><span>Now<strong>{show(valueNow(k, ear.current))}</strong></span><button className="btn main" disabled={saving} onClick={() => use(k)}>It matches</button></li>)}</ul>
    <p className="hint">{target.source === 'rpm' ? 'Rev the engine a little, and see if it follows.' : target.source === 'fuel_level' ? 'It should be close to your fuel gauge. Look again after you fill up.' : 'Watch it change with your dash before you decide.'}</p>
    <button className="btn" onClick={() => setStep('guide')}>It does not match. Search for it</button>
  </>)

  if (step === 'results') return page(found.length ? 'Which one follows your dash?' : 'Nothing fits yet', <>
    {found.length ? <>
      <p>These numbers changed the way your dash did. Change it a little more, and pick the one that keeps up.</p>
      <ul className="matches">{found.map((f, i) => <li key={`${f.place.id}/${f.place.byte}/${f.place.shift}`}>
        <span>{f.sure > 0.8 ? 'Very likely' : f.sure > 0.6 ? 'Likely' : 'Possible'}<strong>{show(valueNow(f, ear.current))}</strong>
          <small>{isSwitch(target) ? 'It changed each time you switched it.' : `It went from ${show(f.gave[0])} to ${show(f.gave[1])}.`}</small></span>
        <button className="btn main" aria-label={`Use number ${i + 1}`} disabled={saving} onClick={() => use(f)}>This one</button></li>)}</ul>
    </> : <p>None of the {now.heard} messages changed like your dash. This reading may run on other wires, or the recordings were too close together.</p>}
    <div className="buttons">
      <button className="btn" onClick={() => setStep('guide')}>Record once more</button>
      <button className="btn" onClick={() => { setMoments([]); save(mine.id, target.source, []); setStep('guide') }}>Start over</button>
    </div>
  </>)

  const all = asks(target, unit), ask = all[Math.min(moments.length, all.length - 1)]
  const enough = moments.length >= Math.min(all.length, kind === 'switch' ? 4 : all.length)
  return <GuideStep key={`${moments.length}/${unit.id}`} page={page} ask={enough ? { ...ask, title: 'Record once more', text: 'At a value you have not recorded yet.' } : ask} number={moments.length + 1} of={Math.max(all.length, moments.length + 1)}
    unit={unit} fuel={target.source === 'fuel_level'} onOff={kind === 'switch'} recording={!!recording} old={moments.map((m) => ({ ...m, text: show(m.value) }))}
    canSearch={new Set(moments.map((m) => m.value)).size > 1 && moments.length >= (kind === 'switch' ? 3 : 2)} onSearch={() => setStep('results')}
    onOver={() => { setMoments([]); save(mine.id, target.source, []) }}
    onRecord={(v) => { ear.current.start(Date.now()); setRecording({ value: (v - unit.offset) / unit.scale }) }} />
}

const FUEL = [{ value: 12.5, label: '⅛' }, { value: 25, label: '¼' }, { value: 50, label: '½' }, { value: 75, label: '¾' }, { value: 100, label: 'Full' }]

function GuideStep({ page, ask, number, of, unit, fuel, onOff, recording, old, canSearch, onSearch, onOver, onRecord }: {
  page: (title: string, body: ReactNode) => ReactNode; ask: Ask; number: number; of: number; unit: Unit; fuel: boolean; onOff: boolean; recording: boolean
  old: { value: number; at: number; text: string }[]; canSearch: boolean; onSearch: () => void; onOver: () => void; onRecord: (v: number) => void
}) {
  const [value, setValue] = useState(ask.start ?? (fuel ? 25 : unit.min))
  return page(ask.title, <>
    <p className="hint">Recording {number} of {of}</p>
    <p>{ask.text}</p>
    {!onOff && <div>
      {fuel && <div className="buttons" role="group" aria-label="Fuel gauge">{FUEL.map((f) => <button key={f.label} className="btn" aria-pressed={value === f.value} disabled={recording} onClick={() => setValue(f.value)}>{f.label}</button>)}</div>}
      <NumberField label={`Your dash shows${unit.label && unit.id !== 'rpm' ? `, ${unit.label}` : ''}`} value={value} step={unit.id === 'rpm' ? 100 : fuel ? 5 : 1} onCommit={(v) => { if (Math.abs(v) > 100000) return 'Enter what the dash shows.'; setValue(v); return null }} />
    </div>}
    {recording ? <div className="recording" role="status"><i style={{ animationDuration: `${SECONDS}s` }} /><p>Recording. Keep everything as it is.</p></div>
      : <button className="big" onClick={() => onRecord(value)}>{onOff ? `It is ${value ? 'on' : 'off'}. Record` : 'It rests there. Record'}</button>}
    {canSearch && !recording && <button className={number > of - 1 ? 'btn main' : 'btn'} onClick={onSearch}>Show what fits</button>}
    {old.length > 0 && !recording && <>
      <p className="hint">Recorded: {old.map((m) => m.text).join(', ')}{Date.now() - old[0].at > 12 * 3600_000 ? `. The first one on ${new Date(old[0].at).toLocaleDateString()}` : ''}.</p>
      <div className="buttons"><button className="btn" onClick={onOver}>Start over</button></div>
    </>}
  </>)
}
