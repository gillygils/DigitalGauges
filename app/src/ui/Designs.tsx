import { useEffect, useRef, useState } from 'react'
import { MAX_NAME, fileName, packDesigns, uniqueName, unpackDesigns, type Design } from '../gauge/design.ts'
import { defaultScene } from '../gauge/scene.ts'
import { FileButton } from './fields.tsx'
import { readTextFile, saveTextFile } from './files.ts'
import { useImage } from './images.ts'
import { newId, readDesigns, removeDesign, writeDesign, type Stored } from './store.ts'
import { Thumb } from './Thumb.tsx'

const FULL = 'The browser has no room for another design. Save some to files, then delete them here.'

function Card({ design, current, onOpen }: { design: Stored; current: boolean; onOpen: () => void }) {
  const image = useImage(design.scene.image)
  return (
    <button aria-pressed={current} onClick={onOpen}>
      <Thumb scene={design.scene} theme="day" image={image} />
      <span>{design.name}</span>
    </button>
  )
}

interface Props {
  current: Stored
  saved: boolean
  onLoad: (d: Stored) => void
  onRename: (name: string) => void
  onClose: () => void
}

/** The list of designs, and moving them in and out as files. */
export function Designs({ current, saved, onLoad, onRename, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const inFile = useRef<Stored['scene'] | null>(null)
  const [others, setOthers] = useState(() => readDesigns(localStorage))
  const [deleting, setDeleting] = useState(false)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  // The open design may be newer than its saved copy.
  const list = others.some((d) => d.id === current.id) ? others.map((d) => (d.id === current.id ? current : d)) : [current, ...others]
  const names = list.map((d) => d.name)

  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
  }, [])

  const open = (d: Stored, text?: string) => {
    if (d.id !== current.id) onLoad(d)
    setOthers(readDesigns(localStorage))
    setDeleting(false)
    setNote(text ? { text, bad: false } : null)
  }
  /** Leaving a design that is saved neither here nor in a file would lose it. */
  const safe = () => {
    const ok = saved || inFile.current === current.scene
    if (!ok) setNote({ text: 'This design is not saved in the browser. Save it to a file first, so you do not lose it.', bad: true })
    return ok
  }
  const add = (designs: Design[], text: string) => {
    if (!safe()) return
    const used = [...names]
    const added: Stored[] = []
    for (const d of designs) {
      const next = { id: newId(), name: uniqueName(d.name, used), scene: d.scene }
      if (!writeDesign(localStorage, next)) {
        added.forEach((a) => removeDesign(localStorage, a.id))
        setNote({ text: FULL, bad: true })
        return
      }
      used.push(next.name)
      added.push(next)
    }
    open(added.at(-1)!, text)
  }
  const openFile = async (file: File) => {
    try {
      const { designs, skipped } = unpackDesigns(await readTextFile(file))
      // The list shows the newest first, so adding the last one first keeps the order.
      add([...designs].reverse(), (designs.length === 1 ? `Opened "${designs[0].name}".` : `Added ${designs.length} designs.`) +
        (skipped ? ` ${skipped} could not be read.` : ''))
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true })
    }
  }
  const save = (name: string, designs: Design[]) => {
    inFile.current = current.scene
    saveTextFile(fileName(name), packDesigns(designs))
    setNote({ text: `Saved as ${fileName(name)}. Look in your downloads.`, bad: false })
  }
  const remove = () => {
    removeDesign(localStorage, current.id)
    const next = list.find((d) => d.id !== current.id) ?? { id: newId(), name: 'My gauge', scene: defaultScene() }
    onLoad(next)
    setOthers(readDesigns(localStorage))
    setDeleting(false)
    setNote({ text: `Deleted "${current.name}".`, bad: false })
  }

  return (
    <dialog ref={dialog} className="designs" aria-labelledby="designs-title" onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="designs-body">
        <div className="designs-head">
          <h2 id="designs-title">Designs</h2>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
        <div className="styles">
          {list.map((d) => <Card key={d.id} design={d} current={d.id === current.id} onOpen={() => d.id !== current.id && safe() && open(d)} />)}
        </div>
        <div className="buttons">
          <button className="btn" onClick={() => add([{ name: 'New gauge', scene: defaultScene() }], 'Started a new design.')}>New design</button>
          <FileButton accept="" onFile={openFile}>Open a file</FileButton>
          {list.length > 1 && <button className="btn" onClick={() => save('All gauge designs', list)}>Save all to one file</button>}
        </div>
        {note && <p className={note.bad ? 'error' : 'hint'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}

        <h3>This design</h3>
        <div className="field">
          <label htmlFor="design-name">Name</label>
          <input id="design-name" value={current.name} maxLength={MAX_NAME} autoComplete="off"
            onChange={(e) => onRename(e.target.value)} onBlur={() => onRename(current.name.trim() || 'Untitled')} />
        </div>
        <div className="buttons">
          {deleting ? <>
            <span>Delete "{current.name}"? This cannot be undone.</span>
            <button className="btn" onClick={() => setDeleting(false)}>Keep it</button>
            <button className="btn danger" onClick={remove}>Delete it</button>
          </> : <>
            <button className="btn" onClick={() => save(current.name, [current])}>Save to a file</button>
            <button className="btn" onClick={() => add([current], 'Made a copy. You are now editing the copy.')}>Make a copy</button>
            <button className="btn" onClick={() => setDeleting(true)}>Delete</button>
          </>}
        </div>
        <p className="hint">Changes save by themselves in this browser. A file is your backup, and moves a design to another device. It includes the face picture.</p>
        {import.meta.env.PROD && <p className="hint"><a href="licenses.txt" target="_blank" rel="noreferrer">Font and software licenses</a></p>}
      </div>
    </dialog>
  )
}
