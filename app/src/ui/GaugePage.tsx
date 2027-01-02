import { useState, type ReactNode } from 'react'
import { sourceOf } from '../gauge/sources.ts'
import { getPreset, inputName, klineOn, noReadings, type CarSetup } from '../sensors/setup.ts'
import { Section, Switch } from './fields.tsx'
import { FIRST_VERSION, versionState } from '../link/version.ts'
import { RELEASES } from './releases.ts'
import type { Owned } from '../link/owned.ts'
import type { Gauge } from './useGauge.ts'

/** One gauge's settings. Without a connection, only what the app keeps about it. */
export function GaugePage({ gauge, mine, onForget, onSensors, setupState, children }: {
  gauge: Gauge; mine: Owned; onForget: () => void; onSensors: () => void; setupState: SetupState; children?: ReactNode
}) {
  const { info, busy, disconnect, act } = gauge
  const [deleting, setDeleting] = useState<number | null>(null)
  const isHere = !!info && gauge.here?.id === mine.id
  const about = <NameSection key={mine.id} gauge={gauge} mine={mine} />
  const setup = mine.setup
  const sensors = <SensorsRow setup={setup} onOpen={onSensors} />
  const forget = <Section title={isHere ? 'Connection' : 'Forget this gauge'}>
    {!isHere && <p className="hint">Connect to it to change what it shows, its night colors and demo readings.</p>}
    <div className="buttons">
      {isHere && <button className="btn" disabled={busy} onClick={disconnect}>Disconnect</button>}
      <button className="btn" disabled={busy} onClick={onForget}>Forget this gauge</button>
    </div>
    <p className="hint">Forgetting it only takes it off your list. The gauge itself does not change.</p>
  </Section>
  if (!info || !isHere) return <main className="page">{about}{sensors}{forget}</main>
  const demo = setupState.demo
  return (
    <main className="page">
      {children}
      {about}
      <Section title="On the gauge">
        {info.demo === undefined ? demo && <p className="hint">The gauge is in demo mode, so its readings are made up. Real ones start when you save its sensors.</p> : null}
        {info.faces.length ? <ul className="on-gauge">
          {info.faces.map((f) => (
            <li key={f.slot}>
              <span>{f.name}</span>
              <div className="buttons">
                {deleting === f.slot ? <>
                  <button className="btn" onClick={() => setDeleting(null)}>Keep</button>
                  <button className="btn danger" disabled={busy} onClick={() => { setDeleting(null); act('Removing...', async (l) => { await l.remove(f.slot); return `Removed "${f.name}" from the gauge.` }) }}>Remove it</button>
                </> : <>
                  <button className="btn" aria-pressed={f.slot === info.current} disabled={busy} aria-label={`Show ${f.name}`}
                    onClick={() => f.slot !== info.current && act('', async (l) => { await l.show(f.slot); return null })}>{f.slot === info.current ? 'Showing' : 'Show'}</button>
                  <button className="btn" disabled={busy} aria-label={`Remove ${f.name}`} onClick={() => setDeleting(f.slot)}>Remove</button>
                </>}
              </div>
            </li>
          ))}
        </ul> : <p className="hint">No faces yet. Tap Show on one in the Faces tab.</p>}
        <p className="hint">{info.faces.length} of {info.slots} places used. Keep one free, because the gauge needs it to change a face. Removing one here does not delete it from My Faces.</p>
        {info.demo !== undefined && <>
          <Switch label="Demo readings" checked={info.demo} onChange={(on) => act('', async (l) => { await l.demo(on); return null })} />
          <p className="hint">Made-up readings that sweep, for testing on the bench. The choice lasts until the gauge restarts.</p>
        </>}
        <Switch label="Night colors" checked={info.night} onChange={(on) => act('', async (l) => { await l.night(on); return null })} />
      </Section>

      {sensors}

      <Program version={info.version} />

      {forget}
    </main>
  )
}

/** What the gauge listens to, and the way to change it. */
function SensorsRow({ setup, onOpen }: { setup: CarSetup | null; onOpen: () => void }) {
  const list = setup?.sensors ?? []
  return (
    <Section title="Sensors">
      {setup && !noReadings(setup) ? <dl className="from">
        {list.map((s) => <div key={s.source}><dt>{sourceOf(s).name}</dt><dd>{getPreset(s.preset)?.name ?? 'My own sensor'}, input {inputName(s.input)}</dd></div>)}
        {setup?.messages.map((m) => <div key={m.source}><dt>{sourceOf(m).name}</dt><dd>The car's own messages</dd></div>)}
        {setup?.car === 'obd' && <div><dt>Car's OBD2 port</dt><dd>On</dd></div>}
        {setup && klineOn(setup) && <div><dt>K-line, for older cars</dt><dd>On</dd></div>}
        {setup?.car === 'listen' && !setup.messages.length && <div><dt>The car's own messages</dt><dd>On</dd></div>}
      </dl> : <p className="hint">Nothing set up yet, so this gauge has no real readings to show.</p>}
      <div className="buttons"><button className="btn main" onClick={onOpen}>{setup && !noReadings(setup) ? 'Change sensors' : 'Set up sensors'}</button></div>
    </Section>
  )
}

function NameSection({ gauge, mine }: { gauge: Gauge; mine: Owned }) {
  const [name, setName] = useState(mine.name)
  const here = gauge.here?.id === mine.id
  return (
    <Section title="Name">
      <form className="rename" onSubmit={(e) => { e.preventDefault(); gauge.rename(mine.id, name) }}>
        <input aria-label="Gauge name" value={name} maxLength={24} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        <button className="btn main" disabled={gauge.busy || !name.trim() || name.trim() === mine.name}>Save</button>
      </form>
      {!here ? <p className="hint">Connect first if the name should also change in the Bluetooth list.</p>
        : gauge.info?.name === undefined && <p className="hint">The name is kept in this app. To see it in the Bluetooth list too, the gauge needs a newer program.</p>}
    </Section>
  )
}

/** The gauge program's version, and what a newer one brings. */
function Program({ version }: { version?: string }) {
  const v = versionState(version, RELEASES)
  const newest = RELEASES[0]
  return (
    <Section title="Gauge program">
      <div>
        <div className="field"><span>Version</span><strong>{version ?? `Older than ${FIRST_VERSION}`}</strong></div>
        {v.state === 'current' && <p className="hint">Up to date.</p>}
        {v.state === 'newer' && <p className="hint">Newer than this app knows about. Close the app and open it again to get its newest version.</p>}
      </div>
      {v.state === 'old' && <>
        <p>Version {newest.version} is available.</p>
        {v.missing.map((r) => <div key={r.version} className="release">
          <h3>New in {r.version}</h3>
          <ul>{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>)}
        <p className="hint">The gauge cannot update itself. Upload the new gauge program from a computer with Arduino IDE. Your faces and sensor setup are sent from this app, so nothing in it is lost.</p>
      </>}
      {version && RELEASES.length > 0 && v.state !== 'old' && <details className="release">
        <summary>What each version brought</summary>
        {RELEASES.map((r) => <div key={r.version}><h3>{r.version}</h3><ul>{r.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>)}
      </details>}
    </Section>
  )
}

export interface SetupState {
  /** The gauge and the app have the same setup, or no gauge is connected. */
  same: boolean
  demo: boolean
  theirs: CarSetup | null
}
