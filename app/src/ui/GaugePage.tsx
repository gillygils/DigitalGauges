import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { packSetup, setupTooBig, unpackSetup, type CarSetup } from '../sensors/setup.ts'
import { ConnectPanel } from './Connect.tsx'
import { Section, Switch } from './fields.tsx'
import type { Gauge } from './useGauge.ts'

/** What is on the gauge itself. */
export function GaugePage({ gauge, setup, setSetup, setupState, children }: {
  gauge: Gauge; setup: CarSetup; setSetup: Dispatch<SetStateAction<CarSetup>>; setupState: SetupState; children?: ReactNode
}) {
  const { info, busy, setupText, disconnect, act, setNote } = gauge
  const [deleting, setDeleting] = useState<number | null>(null)
  if (!info) return (
    <main className="page">
      <Section title={gauge.locked ? 'Enter the code' : 'Connect to the gauge'}><ConnectPanel gauge={gauge} /></Section>
    </main>
  )
  const demo = setupState.demo
  return (
    <main className="page">
      {children}
      <Section title="On the gauge">
        {info.demo === undefined ? demo && <p className="hint">The gauge is in demo mode, so its readings are made up. Real ones start when it gets a sensor setup.</p> : null}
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

      <Section title="Sensor setup">
        <p className="hint">{setupState.same ? 'The gauge has the setup from your Sensors tab.' : 'The setup on your Sensors tab is different from the one on the gauge.'}</p>
        {!setupState.same && <div className="buttons">
          <button className="btn" disabled={busy || setupTooBig(setup)} onClick={() => gauge.sendSetup(packSetup(setup))}>Send mine to the gauge</button>
          {setupState.theirs && <button className="btn" disabled={busy} onClick={() => { setSetup(unpackSetup(setupText!)); setNote({ text: 'Copied the setup from the gauge to your Sensors tab.', bad: false }) }}>Use the one on the gauge</button>}
        </div>}
      </Section>

      <Section title="Connection">
        <div className="buttons"><button className="btn" disabled={busy} onClick={disconnect}>Disconnect</button></div>
      </Section>
    </main>
  )
}

export interface SetupState {
  /** The gauge and the app have the same setup, or no gauge is connected. */
  same: boolean
  demo: boolean
  theirs: CarSetup | null
}
