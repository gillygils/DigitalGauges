import { useEffect, useRef, useState } from 'react'
import { hasBluetooth } from '../link/bluetooth.ts'
import { hasUsb } from '../link/usb.ts'
import { Icon } from './icons.tsx'
import type { Gauge } from './useGauge.ts'

const BLUEFY = 'https://apps.apple.com/app/id1492822055'

/** Connecting, and the code that unlocks a gauge over Bluetooth. */
export function ConnectPanel({ gauge }: { gauge: Gauge }) {
  const { locked, unlock, busy, note, connect, disconnect } = gauge
  const [code, setCode] = useState('')
  const message = note && <p className={note.bad ? 'error' : 'hint'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>
  if (locked) return (
    <form className="code" onSubmit={(e) => { e.preventDefault(); unlock(code); setCode('') }}>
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
      {hasBluetooth() && <button className="btn main" disabled={busy} onClick={() => connect('bluetooth')}>Connect by Bluetooth</button>}
      {hasUsb() && <button className={hasBluetooth() ? 'btn' : 'btn main'} disabled={busy} onClick={() => connect('usb')}>Connect by USB</button>}
    </div>}
    {hasBluetooth() ? <p className="hint">The gauge can be found by Bluetooth for 3 minutes after it starts. If it is not in the list, restart it and stay close.</p>
      : <p className="hint">This browser cannot use Bluetooth. On an iPhone or iPad, open this page in the free <a href={BLUEFY} target="_blank" rel="noreferrer">Bluefy browser</a>. On Android or a computer, use Chrome.</p>}
    {message}
  </>
}

/** Opens over any page. Closes by itself once the gauge is connected. */
export function ConnectSheet({ gauge, onClose }: { gauge: Gauge; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal() }, [])
  const { info } = gauge
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => { if (info) close.current() }, [info])
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="connect-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id="connect-title">{gauge.locked ? 'Enter the code' : 'Connect to the gauge'}</h2>
          <button className="round" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <ConnectPanel gauge={gauge} />
      </div>
    </dialog>
  )
}
