import { Icon } from './icons.tsx'

/** The one button that puts the open face on the gauge. It fills up while sending. */
export function UploadBar({ connected, name, state, busy, sending, progress, onUpload }: {
  connected: boolean; name?: string; state: 'none' | 'old' | 'ready' | 'showing'; busy: boolean; sending: boolean; progress: number | null; onUpload: () => void
}) {
  const label = sending ? (progress === null ? 'Getting ready...' : progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : 'Saving on the gauge...')
    : !connected ? 'Connect and upload' : state === 'showing' ? `On ${name || 'the gauge'}` : state === 'ready' ? 'Show on the gauge' : 'Upload to gauge'
  return (
    <div className="upload" data-tour="upload">
      <button data-pick="upload" className={state === 'showing' && connected && !sending ? 'big settled' : 'big'} disabled={busy || (connected && state === 'showing')} onClick={onUpload}>
        {sending && <span className="fill" style={{ width: `${(progress ?? 0) * 100}%` }} />}
        <span className="label">{!sending && <Icon name={state === 'showing' && connected ? 'check' : 'upload'} />}{label}</span>
      </button>
    </div>
  )
}

/** The same button for a gauge's sensors. */
export function SaveBar({ here, name, saved, busy, sending, blocked, onSave }: { here: boolean; name: string; saved: boolean; busy: boolean; sending: boolean; blocked: boolean; onSave: () => void }) {
  const done = here && saved
  return (
    <div className="upload" data-tour="save">
      <button className={done && !sending ? 'big settled' : 'big'} data-pick="save" disabled={busy || done || blocked} onClick={onSave}>
        <span className="label">{!sending && <Icon name={done ? 'check' : 'upload'} />}{sending ? 'Saving on the gauge...' : !here ? `Connect and save to ${name}` : done ? `Saved on ${name}` : `Save to ${name}`}</span>
      </button>
    </div>
  )
}
