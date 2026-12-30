import { useMemo, type ReactNode } from 'react'
import { packDesigns, unpackDesigns, type Design } from '../gauge/design.ts'
import { GALLERY, ownShows, type Collection, type GalleryFace } from '../gauge/gallery.ts'
import type { UsualId } from '../gauge/sources.ts'
import { onGauge } from '../gauge/match.ts'
import { FileButton, Section } from './fields.tsx'
import { readTextFile, saveTextFile } from './files.ts'
import { Icon } from './icons.tsx'
import { useImage } from './images.ts'
import type { Stored } from './store.ts'
import { Thumb } from './Thumb.tsx'
import type { Faces } from './useFaces.ts'
import type { Gauge } from './useGauge.ts'

// Built once, so the small pictures are not drawn again on every change.
const shelf = (source?: UsualId) => GALLERY.map((c) => ({ c, faces: c.faces.map((f) => ({ f, scene: f.build(source && f.places.length === 1 ? [{ source }] : ownShows(f)) })) }))
const SHELF = shelf()

function MyFace({ face, gauge, onOpen, onShow }: { face: Stored; gauge: Gauge; onOpen: () => void; onShow: () => void }) {
  const image = useImage(face.scene.image)
  const there = onGauge(face, gauge.info, gauge.sent)
  const showing = there.state !== 'none' && there.showing
  const current = showing && there.state === 'ready'
  const label = gauge.moving === face.id && gauge.busy ? 'Wait...' : current ? 'Showing' : showing ? 'Update' : 'Show'
  return (
    <li className={showing ? 'face showing' : 'face'}>
      <button className="face-open" aria-label={`Edit ${face.name}`} onClick={onOpen}>
        <Thumb scene={face.scene} theme="day" image={image} />
        <span>{face.name}</span>
      </button>
      <button className="btn small" aria-pressed={current} aria-label={`${label} ${face.name}${current ? '' : ' on the gauge'}`} disabled={gauge.busy} onClick={() => !current && onShow()}>{label}</button>
    </li>
  )
}

interface Props {
  faces: Faces
  gauge: Gauge
  onOpen: (d: Stored) => void
  onShow: (d: Stored) => void
  onNew: () => void
  onPick: (c: Collection, f: GalleryFace) => void
  /** Starts a face with the user's own animation. */
  onOwn: () => void
  /** Runs something that can fail with a message for the user. */
  attempt: (job: () => string | null | Promise<string | null>) => void
  /** The first setup shows only the gallery, with one face to tap. */
  only?: string
  /** What its faces show there. */
  source?: UsualId
  children?: ReactNode
}

/** The user's own faces first, then the gallery to add more from. */
export function FacesPage({ faces, gauge, onOpen, onShow, onNew, onPick, onOwn, attempt, only, source, children }: Props) {
  const shown = useMemo(() => (only && source ? shelf(source) : SHELF), [only, source])
  const openFile = (file: File) => attempt(async () => {
    const { designs, skipped } = unpackDesigns(await readTextFile(file))
    // The list shows the newest first, so adding the last one first keeps the order.
    faces.add([...designs].reverse() as Design[])
    return (designs.length === 1 ? `Added "${designs[0].name}".` : `Added ${designs.length} faces.`) + (skipped ? ` ${skipped} could not be read.` : '')
  })
  const { info } = gauge
  return (
    <main className="page wide">
      {children}
      {!only && <Section title="My Faces">
        <ul className="face-grid">
          <li className="face">
            <button className="face-open" onClick={onNew}>
              <span className="new-face"><Icon name="plus" /></span>
              <span>New face</span>
            </button>
          </li>
          {faces.list.map((d) => <MyFace key={d.id} face={d} gauge={gauge} onOpen={() => onOpen(d)} onShow={() => onShow(d)} />)}
        </ul>
        <p className="hint">Tap a face to change it. {info ? 'Show puts it on the gauge. The first time takes longer, because it has to be sent.' : 'Show puts it on the gauge, and connects first if needed.'}</p>
      </Section>}

      <h2 className="shelf">Face Gallery</h2>
      {!only && <p className="hint">Tap a face to choose what it shows.</p>}
      {shown.map(({ c, faces: row }) => (
        <section className="group" key={c.id} aria-label={c.name}>
          <h3>{c.name}</h3>
          <ul className="face-grid">
            {row.map(({ f, scene }) => (
              <li className="face" key={f.id} data-tour={`${c.id}/${f.id}`}>
                <button data-pick={`${c.id}/${f.id}`} className="face-open" aria-label={`${c.name}, ${f.name}`} onClick={() => onPick(c, f)}>
                  <Thumb scene={scene} theme="day" image={null} />
                  <span>{f.name}</span>
                </button>
              </li>
            ))}
            {c.id === 'animated' && !only && <li className="face"><button className="face-open" onClick={onOwn}><span className="new-face"><Icon name="plus" /></span><span>Your own</span></button></li>}
          </ul>
        </section>
      ))}

      {!only && <Section title="Files">
        <div className="buttons">
          <FileButton accept="" onFile={openFile}>Open a file</FileButton>
          <button className="btn" onClick={() => attempt(() => {
            saveTextFile('My gauge faces.dgproj', packDesigns(faces.list))
            faces.keptInFile()
            return 'Saved My gauge faces.dgproj. Look in your downloads.'
          })}>Save all to one file</button>
        </div>
        <p className="hint">Faces are kept in this browser only. A file is your backup, and moves them to another device.</p>
        {import.meta.env.PROD && <p className="hint"><a href="licenses.txt" target="_blank" rel="noreferrer">Font and software licenses</a></p>}
      </Section>}
    </main>
  )
}
