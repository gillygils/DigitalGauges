// Keeps designs in the browser, one entry each, so one bad entry cannot hurt the others.
import { cleanName, type Design } from '../gauge/design.ts'
import { defaultScene, parseScene } from '../gauge/scene.ts'

const PREFIX = 'gauge-studio.design.'
const CURRENT = 'gauge-studio.current'
/** Before there were several designs, the only one was kept here. */
const OLD = 'gauge-studio.scene'

export interface Stored extends Design { id: string }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

let last = 0
/** Ids sort by when the design was made. */
export const newId = (): string => {
  last = Math.max(Date.now(), last + 1)
  return `${last.toString(36).padStart(9, '0')}${Math.random().toString(36).slice(2, 6)}`
}

export function readDesign(store: Storage, id: string): Stored | null {
  try {
    const raw = JSON.parse(store.getItem(PREFIX + id) ?? 'null')
    const scene = raw && parseScene(JSON.stringify(raw.scene) ?? null)
    return scene ? { id, name: cleanName(raw.name), scene } : null
  } catch {
    return null
  }
}

/** Every readable design, newest first. */
export function readDesigns(store: Storage): Stored[] {
  try {
    const ids = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length))
    return ids.sort().reverse().map((id) => readDesign(store, id)).filter((d) => d !== null)
  } catch {
    return []
  }
}

/** Returns false when the browser has no room or does not allow saving. */
export function writeDesign(store: Storage, { id, name, scene }: Stored): boolean {
  try {
    store.setItem(PREFIX + id, JSON.stringify({ name, scene }))
    return true
  } catch {
    return false
  }
}

export function removeDesign(store: Storage, id: string): void {
  try { store.removeItem(PREFIX + id) } catch { /* nothing was saved */ }
}

export function setCurrent(store: Storage, id: string): void {
  try { store.setItem(CURRENT, id) } catch { /* the newest design opens instead */ }
}

/** The design to show at the start. */
export function firstDesign(store: Storage): Stored {
  let id: string | null = null
  let old: string | null = null
  try {
    id = store.getItem(CURRENT)
    old = store.getItem(OLD)
  } catch { /* saving is not allowed */ }
  return (id && readDesign(store, id)) || readDesigns(store)[0] || { id: newId(), name: 'My gauge', scene: parseScene(old) ?? defaultScene() }
}
