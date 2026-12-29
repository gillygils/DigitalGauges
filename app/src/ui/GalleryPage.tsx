import { useMemo, useState } from 'react'
import { colorSet, galleryName, type Collection, type GalleryFace } from '../gauge/gallery.ts'
import type { Design } from '../gauge/design.ts'
import { PRESETS } from '../gauge/scene.ts'
import { SOURCES, type SourceId } from '../gauge/sources.ts'
import { Choice, Section, SelectField } from './fields.tsx'
import { Thumb } from './Thumb.tsx'

/** One gallery face: a large preview, a few choices, and Add. */
export function GalleryPage({ collection: c, start, connected, busy, onAdd }: { collection: Collection; start: GalleryFace; connected: boolean; busy: boolean; onAdd: (d: Design) => void }) {
  const [face, setFace] = useState(start)
  const [colors, setColors] = useState(start.colors)
  const [source, setSource] = useState<SourceId>('boost')
  const [theme, setTheme] = useState<'day' | 'night'>('day')
  const scene = useMemo(() => ({ ...face.build(source), colors: colorSet(colors) }), [face, source, colors])
  const styles = useMemo(() => c.faces.map((f) => ({ f, scene: f.build(source) })), [c, source])
  return (
    <main className="page gallery">
      <div className="gallery-top">
        <div className="gallery-preview"><Thumb scene={scene} theme={theme} image={null} /></div>
        <div>
          <h2>{c.name}</h2>
          <p className="hint">{c.about}</p>
          <button className="btn main" disabled={busy} onClick={() => onAdd({ name: galleryName(c, face, source), scene })}>{connected ? 'Add and show' : 'Add'}</button>
        </div>
      </div>
      <Section title="Style">
        <ul className="face-grid">
          {styles.map((s) => (
            <li className="face" key={s.f.id}>
              <button className="face-open" aria-pressed={s.f === face} onClick={() => { setFace(s.f); setColors(s.f.colors) }}>
                <Thumb scene={s.scene} theme="day" image={null} />
                <span>{s.f.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Colors">
        <div className="presets" role="group" aria-label="Colors">
          {PRESETS.map((p) => (
            <button key={p.id} aria-pressed={p.id === colors} onClick={() => setColors(p.id)}>
              <span className="swatch" style={{ background: p.colors[theme].face, borderColor: p.colors[theme].marks }}><i style={{ background: p.colors[theme].live }} /></span>
              {p.name}
            </button>
          ))}
        </div>
        <Choice label="Preview" value={theme} onChange={setTheme} options={[{ value: 'day', label: 'Day' }, { value: 'night', label: 'Night' }]} />
      </Section>
      {c.anyReading && <Section title="Reading">
        <SelectField label="Show" value={source} options={SOURCES.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => setSource(v as SourceId)} />
      </Section>}
      <p className="hint">Once added, you can change everything: range, units, warnings, lettering, picture and layout.</p>
    </main>
  )
}
