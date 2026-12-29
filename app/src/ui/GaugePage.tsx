import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { exportFace, faceName, faceProblem } from '../gauge/face.ts'
import type { Scene } from '../gauge/scene.ts'
import { hasBluetooth } from '../link/bluetooth.ts'
import { hasUsb } from '../link/usb.ts'
import { packSetup, setupTooBig, unpackSetup, type CarSetup } from '../sensors/setup.ts'
import { Section, Switch } from './fields.tsx'
import { saveBytes } from './files.ts'
import { Thumb } from './Thumb.tsx'
import type { Gauge } from './useGauge.ts'

const BLUEFY = 'https://apps.apple.com/app/id1492822055'

interface Props {
  gauge: Gauge
  name: string
  scene: Scene
  image: HTMLImageElement | null
  setup: CarSetup
  setSetup: Dispatch<SetStateAction<CarSetup>>
}

export function GaugePage({ gauge, name, scene, image, setup, setSetup }: Props) {
  const { info, locked, unlock, busy, progress, note, setNote, connect, disconnect, act } = gauge
  const [deleting, setDeleting] = useState<number | null>(null)
  const [code, setCode] = useState('')
  const loading = !!scene.image && !image
  const problem = faceProblem(scene)
  const onGauge = faceName(name)
  const replaces = info?.faces.some((f) => f.name === onGauge)
  const full = !!info && info.faces.length >= info.slots

  // A phone that falls asleep would drop the connection in the middle.
  useEffect(() => {
    if (!busy || !info || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, over = false
    navigator.wakeLock.request('screen').then((l) => { if (over) l.release(); else lock = l }, () => {})
    return () => { over = true; lock?.release() }
  }, [busy, info])

  /** Lets the page show what it is doing before the drawing starts. */
  const makeFace = async () => {
    await new Promise((r) => setTimeout(r, 30))
    return exportFace(name, scene, image)
  }

  return (
    <main className="sensors">
      <Section title={info ? 'Connected' : locked ? 'Enter the code' : 'Connect to the gauge'}>
        {info ? <div className="buttons">
          <button className="btn" disabled={busy} onClick={disconnect}>Disconnect</button>
        </div> : locked ? <form className="code" onSubmit={(e) => { e.preventDefault(); unlock(code); setCode('') }}>
          <label htmlFor="code">Type the 6 digits on the gauge's screen. They last one minute.</label>
          <input id="code" value={code} inputMode="numeric" autoComplete="off" autoFocus placeholder="000000"
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          <div className="buttons">
            <button className="btn main" disabled={busy || code.length !== 6}>Unlock</button>
            <button type="button" className="btn" disabled={busy} onClick={() => { setCode(''); disconnect() }}>Cancel</button>
          </div>
        </form> : <>
          {(hasBluetooth() || hasUsb()) && <div className="buttons">
            {hasBluetooth() && <button className="btn" disabled={busy} onClick={() => connect('bluetooth')}>Connect by Bluetooth</button>}
            {hasUsb() && <button className="btn" disabled={busy} onClick={() => connect('usb')}>Connect by USB</button>}
          </div>}
          {hasBluetooth() ? <p className="hint">The gauge can be found by Bluetooth for 3 minutes after it starts. If it is not in the list, restart it and stay close.</p>
            : <p className="hint">This browser cannot use Bluetooth. On an iPhone or iPad, open this page in the free <a href={BLUEFY} target="_blank" rel="noreferrer">Bluefy browser</a>. On Android or a computer, use Chrome.</p>}
        </>}
        {note && <p className={note.bad ? 'error' : 'hint'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}
        {progress !== null && <progress value={progress} aria-label="Sent" />}
      </Section>

      <Section title="This design">
        <div className="send">
          <Thumb scene={scene} theme="day" image={image} />
          <div>
            <h3>{name}</h3>
            <p className="hint">Day and night colors are both included.</p>
          </div>
        </div>
        {problem && <p className="error">{problem}</p>}
        <div className="buttons">
          <button className="btn main" disabled={!info || busy || !!problem || loading} onClick={() => act('Preparing...', async (l, i, sent) => {
            const face = await makeFace()
            setNote({ text: 'Sending. Keep this page open.', bad: false })
            await l.sendFace(face, i, (share) => {
              sent(share)
              if (share === 1) setNote({ text: 'Saving. The gauge goes dark for a few seconds.', bad: false })
            })
            return `"${onGauge}" is on the gauge.`
          })}>Send to the gauge</button>
          <button className="btn" disabled={busy || !!problem || loading} onClick={async () => {
            try {
              saveBytes(`${onGauge.replace(/[\\/:*?"<>|]/g, '-')}.dgf`, await makeFace())
              setNote({ text: 'Saved the gauge file. Look in your downloads.', bad: false })
            } catch (e) {
              setNote({ text: (e as Error).message, bad: true })
            }
          }}>Save the gauge file</button>
        </div>
        {!info ? <p className="hint">Connect first to send it.</p>
          : replaces ? <p className="hint">This replaces the "{onGauge}" already on the gauge.</p> : null}
        {full && <p className="hint">The gauge is full. Delete a design below before sending.</p>}
      </Section>

      {info && <Section title="On the gauge">
        {info.faces.length ? <ul className="on-gauge">
          {info.faces.map((f) => (
            <li key={f.slot}>
              <span>{f.name}</span>
              <div className="buttons">
                {deleting === f.slot ? <>
                  <button className="btn" onClick={() => setDeleting(null)}>Keep</button>
                  <button className="btn danger" disabled={busy} onClick={() => { setDeleting(null); act('Deleting...', async (l) => { await l.remove(f.slot); return `Deleted "${f.name}" from the gauge.` }) }}>Delete it</button>
                </> : <>
                  <button className="btn" aria-pressed={f.slot === info.current} disabled={busy} aria-label={`Show ${f.name}`}
                    onClick={() => f.slot !== info.current && act('', async (l) => { await l.show(f.slot); return null })}>{f.slot === info.current ? 'Showing' : 'Show'}</button>
                  <button className="btn" disabled={busy} aria-label={`Delete ${f.name}`} onClick={() => setDeleting(f.slot)}>Delete</button>
                </>}
              </div>
            </li>
          ))}
        </ul> : <p className="hint">No designs yet.</p>}
        <Switch label="Night colors" checked={info.night} onChange={(on) => act('', async (l) => { await l.night(on); return null })} />
      </Section>}

      {info && <Section title="Sensor setup">
        <div className="buttons">
          <button className="btn" disabled={busy || setupTooBig(setup)} onClick={() => act('Sending the sensor setup...', async (l, _i, sent) => {
            await l.sendSetup(packSetup(setup), sent)
            return 'The gauge has your sensor setup.'
          })}>Send my sensor setup</button>
          <button className="btn" disabled={busy} onClick={() => act('Reading the sensor setup...', async (l) => {
            const next = unpackSetup(await l.readSetup())
            setSetup(next)
            return `Copied the gauge's setup to the Sensors page: ${next.sensors.length} added sensor${next.sensors.length === 1 ? '' : 's'}.`
          })}>Copy it from the gauge</button>
        </div>
        <p className="hint">Sending replaces the setup on the gauge. Copying replaces the one on your Sensors page. {setup.sensors.length === 0 && setup.car === 'off' ? 'Yours is empty, so the gauge would show made-up readings.' : ''}</p>
      </Section>}
    </main>
  )
}
