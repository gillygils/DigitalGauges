import { useCallback, useMemo, useRef, useState } from 'react'
import { uniqueName, type Design } from '../gauge/design.ts'
import type { Scene } from '../gauge/scene.ts'
import { newId, readDesigns, removeDesign, writeDesign, type Stored } from './store.ts'

/** Faces the user has. The open one may be newer than its saved copy. */
export function useFaces(current: Stored, saved: boolean, load: (d: Stored) => void) {
  const [stored, setStored] = useState(() => readDesigns(localStorage))
  const inFile = useRef<Stored['scene'] | null>(null)
  const list = useMemo(() => stored.some((d) => d.id === current.id)
    ? stored.map((d) => (d.id === current.id ? current : d)) : [current, ...stored], [stored, current])

  /** Reads the saved faces again. Edits to the open face are only in `current` until then. */
  const refresh = useCallback(() => setStored(readDesigns(localStorage)), [])

  /** Throws a message if leaving the open face would lose it. */
  const leave = () => {
    if (!saved && inFile.current !== current.scene) throw new Error('This face is not saved in the browser. Save it to a file first, so you do not lose it.')
  }
  const open = (d: Stored) => {
    if (d.id === current.id) return
    leave()
    load(d)
    refresh()
  }
  /** Saves new faces, newest last, and opens the last one. */
  const add = (designs: Design[]): Stored => {
    leave()
    const used = list.map((d) => d.name)
    const added: Stored[] = []
    for (const d of designs) {
      const next = { id: newId(), name: uniqueName(d.name, used), scene: d.scene }
      if (!writeDesign(localStorage, next)) {
        added.forEach((a) => removeDesign(localStorage, a.id))
        throw new Error('The browser has no room for another face. Save some to files, then delete them here.')
      }
      used.push(next.name)
      added.push(next)
    }
    const last = added.at(-1)!
    load(last)
    refresh()
    return last
  }
  /** Deletes the open face and opens another. */
  const remove = (fallback: () => Design) => {
    removeDesign(localStorage, current.id)
    const other = list.find((d) => d.id !== current.id)
    load(other ?? { id: newId(), ...fallback() })
    refresh()
  }
  /** Takes back a face that was only looked at, and opens `next`. */
  const discard = (next?: string) => {
    removeDesign(localStorage, current.id)
    const other = list.find((d) => d.id === next) ?? list.find((d) => d.id !== current.id)
    if (other) load(other)
    refresh()
  }
  /** Removes a face that is not open. */
  const drop = (id: string) => {
    if (id !== current.id) removeDesign(localStorage, id)
    refresh()
  }
  /** Changes every face that `make` gives something else for. */
  const update = (make: (s: Scene) => Scene) => {
    const changed = list.flatMap((d) => { const scene = make(d.scene); return scene === d.scene ? [] : [{ ...d, scene }] })
    if (!changed.every((d) => writeDesign(localStorage, d))) throw new Error('The browser has no room to save this change.')
    // Undo would bring the old one back, so the open face starts over.
    const open = changed.find((d) => d.id === current.id)
    if (open) load(open)
    if (changed.length) refresh()
  }
  return { update, discard, drop, list, open, add, remove, refresh, keptInFile: () => { inFile.current = current.scene } }
}
export type Faces = ReturnType<typeof useFaces>
