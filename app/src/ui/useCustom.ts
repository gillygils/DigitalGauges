import { useEffect, useState } from 'react'
import { mergeCustom, readCustom, type CustomReading } from '../gauge/custom.ts'
import { customIn } from '../gauge/scene.ts'
import type { Owned } from '../link/owned.ts'
import { customOn } from '../sensors/setup.ts'
import type { Stored } from './store.ts'

const KEY = 'gauge-studio.readings'
const load = (): CustomReading[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.flatMap((c) => readCustom(c) ?? []) : []
  } catch {
    return []
  }
}

/** The readings the user made up, with those that came along with a face or a gauge's sensors. */
export function useCustom(faces: Stored[], gauges: Owned[]) {
  const [list, setList] = useState(load)
  useEffect(() => {
    setList((all) => mergeCustom(all, [...faces.flatMap((f) => customIn(f.scene)), ...gauges.flatMap((g) => (g.setup ? customOn(g.setup) : []))]))
  }, [faces, gauges])
  useEffect(() => {
    // Faces and sensors keep a copy, so nothing they need is lost if this fails.
    try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* no room */ }
  }, [list])
  return [list, setList] as const
}
