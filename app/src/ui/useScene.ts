import { useCallback, useEffect, useReducer, useState } from 'react'
import type { Scene } from '../gauge/scene.ts'
import { firstDesign, setCurrent, writeDesign, type Stored } from './store.ts'

const LIMIT = 100

/** The open design, with its undo steps. */
interface History { id: string; name: string; past: Scene[]; now: Scene; future: Scene[]; tag: string; at: number }
type Action =
  | { type: 'set'; make: (s: Scene) => Scene; tag: string; at: number }
  | { type: 'load'; design: Stored } | { type: 'rename'; name: string }
  | { type: 'undo' } | { type: 'redo' }

const opened = ({ id, name, scene }: Stored): History => ({ id, name, past: [], now: scene, future: [], tag: '', at: 0 })

function reduce(h: History, a: Action): History {
  if (a.type === 'load') return opened(a.design)
  if (a.type === 'rename') return { ...h, name: a.name }
  if (a.type === 'undo') {
    if (!h.past.length) return h
    return { ...h, past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future], tag: '', at: 0 }
  }
  if (a.type === 'redo') {
    if (!h.future.length) return h
    return { ...h, past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), tag: '', at: 0 }
  }
  const now = a.make(h.now)
  if (now === h.now) return h
  // Dragging one slider, color or part counts as a single undo step. Each part
  // drag has its own tag, so it stays one step however long it takes.
  const same = a.tag !== '' && a.tag === h.tag && (a.tag.startsWith('drag-') || a.at - h.at < 800)
  return { ...h, past: same ? h.past : [...h.past, h.now].slice(-LIMIT), now, future: [], tag: a.tag, at: a.at }
}

export type Edit = (make: (s: Scene) => Scene, tag?: string) => void

export function useScene() {
  const [h, dispatch] = useReducer(reduce, null, () => opened(firstDesign(localStorage)))
  const [saved, setSaved] = useState(true)
  const edit: Edit = useCallback((make, tag = '') => dispatch({ type: 'set', make, tag, at: Date.now() }), [])

  useEffect(() => {
    setSaved(writeDesign(localStorage, { id: h.id, name: h.name, scene: h.now }))
  }, [h.id, h.name, h.now])
  useEffect(() => setCurrent(localStorage, h.id), [h.id])

  return {
    id: h.id, name: h.name, scene: h.now, edit, saved,
    load: useCallback((design: Stored) => dispatch({ type: 'load', design }), []),
    rename: useCallback((name: string) => dispatch({ type: 'rename', name }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: h.past.length > 0, canRedo: h.future.length > 0,
  }
}
