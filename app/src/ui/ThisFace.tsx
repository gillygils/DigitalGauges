import { useState } from 'react'
import { MAX_NAME, fileName, packDesigns } from '../gauge/design.ts'
import { exportFace, faceName, faceProblem } from '../gauge/face.ts'
import { Section } from './fields.tsx'
import { saveBytes, saveTextFile } from './files.ts'
import type { Stored } from './store.ts'

interface Props {
  face: Stored
  image: HTMLImageElement | null
  onRename: (name: string) => void
  onCopy: () => void
  onDelete: () => void
  onKept: () => void
  attempt: (job: () => string | null | Promise<string | null>) => void
}

/** The open face's name, files, copy and delete. */
export function ThisFace({ face, image, onRename, onCopy, onDelete, onKept, attempt }: Props) {
  const [deleting, setDeleting] = useState(false)
  return (
    <Section title="This face" tour="rest">
      <div className="field">
        <label htmlFor="face-name">Name</label>
        <input id="face-name" value={face.name} maxLength={MAX_NAME} autoComplete="off"
          onChange={(e) => onRename(e.target.value)} onBlur={() => onRename(face.name.trim() || 'Untitled')} />
      </div>
      <div className="buttons">
        {deleting ? <>
          <span>Delete "{face.name}"? This cannot be undone.</span>
          <button className="btn" onClick={() => setDeleting(false)}>Keep it</button>
          <button className="btn danger" onClick={onDelete}>Delete it</button>
        </> : <>
          <button className="btn" onClick={onCopy}>Make a copy</button>
          <button className="btn" onClick={() => attempt(() => {
            saveTextFile(fileName(face.name), packDesigns([face]))
            onKept()
            return `Saved ${fileName(face.name)}. Look in your downloads.`
          })}>Save to a file</button>
          <button className="btn" disabled={!!faceProblem(face.scene) || (!!face.scene.image && !image)} onClick={() => attempt(() => {
            const file = `${faceName(face.name).replace(/[\\/:*?"<>|]/g, '-')}.dgf`
            saveBytes(file, exportFace(face.name, face.scene, image))
            return `Saved ${file}, the kind of file the gauge reads.`
          })}>Save the gauge file</button>
          <button className="btn" onClick={() => setDeleting(true)}>Delete</button>
        </>}
      </div>
    </Section>
  )
}
