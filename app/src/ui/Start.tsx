import { useState, type ReactNode } from 'react'
import type { SourceId } from '../gauge/sources.ts'
import { ArtHello, ArtPair, ArtPower, ArtWire } from './Art.tsx'
import { ConnectPanel } from './Connect.tsx'
import { Icon } from './icons.tsx'
import { Terms, termsAccepted } from './Terms.tsx'
import type { Gauge } from './useGauge.ts'
import { Wheel } from './Wheel.tsx'

/** Steps with a screen of their own. `look`, `edit` and `sensors` happen on the app's real pages. */
export type StartStep = 'welcome' | 'terms' | 'wire' | 'power' | 'pair' | 'connect' | 'name' | 'use' | 'look' | 'edit' | 'sensor' | 'sensors' | 'done'
const ORDER: StartStep[] = ['welcome', 'terms', 'wire', 'power', 'pair', 'connect', 'name', 'use']

const USES: { value: SourceId; label: string; note: string }[] = [
  { value: 'boost', label: 'Boost', note: 'sensor' }, { value: 'lambda', label: 'Air/fuel ratio', note: 'sensor' }, { value: 'oil_pressure', label: 'Oil pressure', note: 'sensor' },
  { value: 'coolant_temp', label: 'Coolant temp', note: 'OBD2' }, { value: 'rpm', label: 'Engine RPM', note: 'OBD2' }, { value: 'speed', label: 'Speed', note: 'OBD2' },
  { value: 'fuel_level', label: 'Fuel level', note: 'OBD2' }, { value: 'fuel_pressure', label: 'Fuel pressure', note: 'sensor' }, { value: 'battery', label: 'Battery voltage', note: 'sensor or OBD2' },
]

const fromCar = (s: SourceId) => USES.find((u) => u.value === s)?.note === 'OBD2'

interface Props {
  step: StartStep
  go: (s: StartStep) => void
  gauge: Gauge
  /** For someone who knows the app, or started this again to look. */
  onLeave: () => void
  again: boolean
  onUse: (source: SourceId) => void
  /** The last screen. */
  done: { source: SourceId; sent: boolean; sensors: boolean; onSensors: () => void }
}

export function Start({ step, go, gauge, onLeave, again, onUse, done }: Props) {
  const [use, setUse] = useState<SourceId>('boost')
  const [skipping, setSkipping] = useState(false)
  const { info, here } = gauge
  const i = ORDER.indexOf(step)
  const back = () => go(step === 'wire' ? 'welcome' : step === 'use' && !info ? 'connect' : ORDER[i - 1])

  const page = (art: ReactNode, title: string, body: ReactNode, action: ReactNode) => (
    <div className="start" key={step}>
      <div className="start-top">
        {i > 0 ? <button className="round" aria-label="Back" onClick={back}><Icon name="back" /></button> : <span />}
        {i > 0 && <div className="dots" aria-label={`Step ${i} of ${ORDER.length - 1}`}>{ORDER.slice(1).map((s, k) => <i key={s} className={k < i ? 'on' : undefined} />)}</div>}
        {again ? <button className="round" aria-label="Close" onClick={onLeave}><Icon name="close" /></button> : <span />}
      </div>
      <div className="start-body">
        {art}
        <h1>{title}</h1>
        {body}
      </div>
      <div className="start-end">{action}</div>
    </div>
  )
  const next = (to: StartStep, label = 'Next') => <button className="big" onClick={() => go(to)}>{label}</button>

  switch (step) {
    case 'welcome': return page(<ArtHello />, 'Set up your first gauge', <p>We'll switch it on, connect it to your phone, and design its first face together.</p>, <>
      <button className="big" onClick={() => { setSkipping(false); go(termsAccepted() ? 'wire' : 'terms') }}>Get started</button>
      {!again && <button className="quiet" onClick={() => { if (termsAccepted()) onLeave(); else { setSkipping(true); go('terms') } }}>I've used this app before</button>}
    </>)
    case 'terms': return page(null, 'Before you start', <Terms onAccept={() => (skipping ? onLeave() : go('wire'))} />, null)
    case 'wire': return page(<ArtWire />, 'Connect the cables', <p>With the car switched off, connect your gauge to its power and sensors. Follow the wiring guide that came with it.</p>, next('power', "It's connected"))
    case 'power': return page(<ArtPower />, 'Switch it on', <p>Park somewhere safe and turn the ignition on. You don't need to start the engine. The gauge's screen lights up.</p>, next('pair', "It's on"))
    case 'pair': return page(<ArtPair />, 'Bring your phone close', <p>Turn on Bluetooth on your phone. A new gauge waits for you, with "Open the app to set me up" on its screen. If you can't find it later, switch it off and on again.</p>, next(info ? 'name' : 'connect', "I'm ready"))
    case 'connect': return page(null, gauge.locked ? 'Enter the code' : 'Connect to your gauge',
      <><p>{gauge.locked ? 'This makes sure nobody else can change your gauge.' : 'Tap connect and pick your gauge from the list. It then shows a 6-digit code on its screen.'}</p><ConnectPanel gauge={gauge} terms onAccept={() => {}} /></>,
      <button className="quiet" onClick={() => go('use')}>I don't have my gauge with me</button>)
    case 'name': return page(null, 'Name your gauge', <NameForm key={here?.id} start={here && !/^Gauge-/.test(here.name) && here.name !== 'My gauge' ? here.name : ''} canKeep={info?.name !== undefined} busy={gauge.busy} button="Save name"
      onSave={async (name) => { if (here) await gauge.rename(here.id, name); gauge.greeted(); go('use') }} />, null)
    case 'use': return page(null, 'What will it show?', <>
      <p>Pick the main thing for this gauge. You can change it or add more later.</p>
      <Wheel label="What the gauge shows" value={use} options={USES} onChange={setUse} />
    </>, <button className="big" onClick={() => onUse(use)}>Continue</button>)
    case 'sensor': return page(<ArtWire />, 'One last thing', <p>{fromCar(done.source)
      ? 'Your gauge is showing made-up numbers right now. Let\'s have it read the real ones from your car.'
      : 'Your gauge is showing made-up numbers right now. Let\'s tell it about your sensor.'}</p>, <>
      <button className="big" onClick={done.onSensors}>{fromCar(done.source) ? 'Set up OBD2' : 'Set up my sensor'}</button>
      <button className="quiet" onClick={() => go('done')}>Later</button>
    </>)
    case 'done': return page(<ArtHello />, done.sent ? 'Your first gauge is ready' : 'Your first face is ready', <p>{!done.sent
      ? 'It is saved in My Faces. Connect your gauge when you have it, then tap Upload to gauge.'
      : done.sensors ? 'If it shows two dashes, it is not getting a reading yet. Check the wiring, and that the ignition is on. Compare it with a trusted gauge before you rely on it.'
      : 'It shows made-up numbers until you set up its sensors. You find them under Gauges, in its settings.'}</p>,
    <button className="big" onClick={onLeave}>Done</button>)
    default: return null
  }
}

const IDEAS = ['Boost', 'AFR', 'Oil', 'Left', 'Center', 'Right']

/** Naming a gauge, right after its first connection or later. */
export function NameForm({ start, canKeep, busy, button, onSave }: { start: string; canKeep: boolean; busy: boolean; button: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(start)
  return (
    <form className="name-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name) }}>
      <label htmlFor="gauge-name">A name helps when you have more than one.</label>
      <input id="gauge-name" value={name} maxLength={24} autoComplete="off" placeholder="Boost" onChange={(e) => setName(e.target.value)} />
      <div className="buttons">{IDEAS.map((n) => <button key={n} type="button" className="btn" aria-pressed={name === n} onClick={() => setName(n)}>{n}</button>)}</div>
      {!canKeep && <p className="hint">The name is kept in this app. To see it in the Bluetooth list too, the gauge needs a newer program.</p>}
      <button className="big" disabled={busy || !name.trim()}>{button}</button>
    </form>
  )
}
