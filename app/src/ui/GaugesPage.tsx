import type { CSSProperties, ReactNode } from 'react'
import type { Owned } from '../link/owned.ts'
import { Icon } from './icons.tsx'
import { useImage } from './images.ts'
import type { Stored } from './store.ts'
import { Thumb } from './Thumb.tsx'
import type { Gauge } from './useGauge.ts'

function GaugeCard({ g, face, connected, busy, onConnect, onSettings }: { g: Owned; face?: Stored; connected: boolean; busy: boolean; onConnect: () => void; onSettings: () => void }) {
  const image = useImage(face?.scene.image ?? null)
  return (
    <li className={connected ? 'glass gauge-card on' : 'glass gauge-card'} style={{ '--glow': face?.scene.colors.day.live ?? '#8a8f99' } as CSSProperties}>
      {face ? <Thumb scene={face.scene} theme="day" image={image} /> : <span className="no-face"><Icon name="faces" /></span>}
      <button className="gauge-name" aria-label={`Settings for ${g.name}`} onClick={onSettings}>
        <strong>{g.name}</strong>
        <small>{connected ? 'Connected' : face ? `Last showed ${face.name}` : 'Not connected'}</small>
      </button>
      {connected ? <button className="btn" onClick={onSettings}>Settings</button>
        : <button className="btn main" disabled={busy} aria-label={`Connect to ${g.name}`} onClick={onConnect}>Connect</button>}
    </li>
  )
}

/** Every gauge the user has. */
export function GaugesPage({ gauge, faces, onConnect, onSettings, onAdd, onGuide, onTerms, children }: {
  gauge: Gauge; faces: Stored[]; onConnect: (g: Owned) => void; onSettings: (g: Owned) => void; onAdd: () => void; onGuide: () => void; onTerms: () => void; children?: ReactNode
}) {
  // The connected one first.
  const list = [...gauge.owned].sort((a, b) => Number(b.id === gauge.here?.id) - Number(a.id === gauge.here?.id))
  return (
    <main className="page">
      {children}
      <section className="group">
        <h2>My Gauges</h2>
        {list.length ? <ul className="gauge-list">
          {list.map((g) => <GaugeCard key={g.id} g={g} face={faces.find((f) => f.id === g.face)} connected={g.id === gauge.here?.id} busy={gauge.busy}
            onConnect={() => onConnect(g)} onSettings={() => onSettings(g)} />)}
        </ul> : <p className="hint">Gauges you connect to are listed here, so you can switch between them.</p>}
        <button className="glass add-gauge" disabled={gauge.busy} onClick={onAdd}><Icon name="plus" />Add a gauge</button>
      </section>
      <section className="group">
        <h2>Help</h2>
        <div className="buttons">
          <button className="btn" onClick={onGuide}>Show the setup guide</button>
          <button className="btn" onClick={onTerms}>Safety and disclaimer</button>
        </div>
      </section>
    </main>
  )
}
