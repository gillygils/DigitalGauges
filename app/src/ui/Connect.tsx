import { useEffect, useRef, useState } from 'react'
import { hasBluetooth } from '../link/bluetooth.ts'
import { hasUsb } from '../link/usb.ts'
import { demo } from '../demo/demo.ts'
import { PretendScreen } from '../demo/PretendScreen.tsx'
import { Sheet } from './Sheet.tsx'
import type { Owned } from '../link/owned.ts'
import { Terms, termsAccepted } from './Terms.tsx'
import type { Gauge } from './useGauge.ts'

const BLUEFY = 'https://apps.apple.com/app/id1492822055'

/** Connecting, and the code that unlocks a gauge over Bluetooth. */
export function ConnectPanel({ gauge, target, terms, onAccept }: { gauge: Gauge; target?: Owned; terms: boolean; onAccept: () => void }) {
  const { locked, unlock, busy, note, connect, disconnect } = gauge
  const [code, setCode] = useState('')
  const message = note && <p className={note.bad ? 'error' : 'hint'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>
  if (!terms) return <Terms onAccept={onAccept} />
  if (locked) return (
    <form className="code" onSubmit={(e) => { e.preventDefault(); unlock(code); setCode('') }}>
      {demo && <div className="pretend-large small"><PretendScreen g={demo.shown} /></div>}
      <label htmlFor="code">Type the 6 digits on the gauge's screen. They last one minute.</label>
      <input id="code" value={code} inputMode="numeric" autoComplete="off" autoFocus placeholder="000000"
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <div className="buttons">
        <button className="btn main" disabled={busy || code.length !== 6}>Unlock</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setCode(''); disconnect() }}>Cancel</button>
      </div>
      {message}
    </form>
  )
  return <>
    {(hasBluetooth() || hasUsb()) && <div className="buttons">
      {hasBluetooth() && <button className="btn main" disabled={busy} onClick={() => connect('bluetooth', target?.key)}>Connect by Bluetooth</button>}
      {hasUsb() && <button className={hasBluetooth() ? 'btn' : 'btn main'} disabled={busy} onClick={() => connect('usb')}>Connect by USB</button>}
    </div>}
    {hasBluetooth() ? <p className="hint">Stay close to the gauge. If it is not in the list, switch it off and on. It can then be found for 3 minutes.</p>
      : <p className="hint">This browser cannot use Bluetooth. On an iPhone or iPad, open this page in the free <a href={BLUEFY} target="_blank" rel="noreferrer">Bluefy browser</a>. On Android or a computer, use Chrome.</p>}
    {message}
  </>
}

/** Opens over any page. Closes by itself once the gauge is connected. */
export function ConnectSheet({ gauge, target, onClose }: { gauge: Gauge; target?: Owned; onClose: (connected: boolean) => void }) {
  const [terms, setTerms] = useState(termsAccepted)
  // Another gauge can still be connected when this opens.
  const began = useRef(gauge.info)
  const { info } = gauge
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!info) began.current = null
    else if (info !== began.current && !began.current) close.current(true)
  }, [info])
  return (
    <Sheet title={!terms ? 'Before you connect' : gauge.locked ? 'Enter the code' : target ? `Connect to ${target.name}` : 'Connect to a gauge'} onClose={() => onClose(false)}>
      {target && terms && !gauge.locked && <p className="hint">Pick "{target.name}"{target.key.startsWith('Gauge-') && target.key !== target.name ? ` or "${target.key}"` : ''} in the list.</p>}
      <ConnectPanel gauge={gauge} target={target} terms={terms} onAccept={() => setTerms(true)} />
    </Sheet>
  )
}
