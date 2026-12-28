import { useCallback, useEffect, useReducer, useState } from 'react'
import { defaultScene, parseScene, type Scene } from '../gauge/scene.ts'

const KEY = 'gauge-studio.scene'
const LIMIT = 100

interface History { past: Scene[]; now: Scene; future: Scene[]; tag: string; at: number }
type Action =
  | { type: 'set'; make: (s: Scene) => Scene; tag: string; at: number }
  | { type: 'undo' } | { type: 'redo' }

function reduce(h: History, a: Action): History {
  if (a.type === 'undo') {
    if (!h.past.length) return h
    return { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future], tag: '', at: 0 }
  }
  if (a.type === 'redo') {
    if (!h.future.length) return h
    return { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), tag: '', at: 0 }
  }
  const now = a.make(h.now)
  if (now === h.now) return h
  // Dragging one slider, color or part counts as a single undo step. Each part
  // drag has its own tag, so it stays one step however long it takes.
  const same = a.tag !== '' && a.tag === h.tag && (a.tag.startsWith('drag-') || a.at - h.at < 800)
  return { past: same ? h.past : [...h.past, h.now].slice(-LIMIT), now, future: [], tag: a.tag, at: a.at }
}

const load = (): Scene => {
  try {
    return parseScene(localStorage.getItem(KEY)) ?? defaultScene()
  } catch {
    return defaultScene()
  }
}

export type Edit = (make: (s: Scene) => Scene, tag?: string) => void

export function useScene() {
  const [h, dispatch] = useReducer(reduce, null, () => ({ past: [], now: load(), future: [], tag: '', at: 0 }))
  const [saved, setSaved] = useState(true)
  const edit: Edit = useCallback((make, tag = '') => dispatch({ type: 'set', make, tag, at: Date.now() }), [])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(h.now))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [h.now])

  return {
    scene: h.now, edit, saved,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: h.past.length > 0, canRedo: h.future.length > 0,
  }
}
