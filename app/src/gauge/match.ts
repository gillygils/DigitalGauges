// Which faces the gauge already has, so swapping only sends what changed.
import { crc32 } from './crc.ts'
import { faceName } from './face.ts'
import type { Scene } from './scene.ts'

/** Raise this when faces are drawn differently, so they are sent again. */
const DRAWING = 1

export interface Sent { id: string; mark: string }
/** By the name on the gauge, which is what the gauge tells faces apart by. */
export type SentList = Record<string, Sent>

interface Named { id: string; name: string; scene: Scene }

/** Settings that came later. Unset, they change nothing, so faces from before do not have to be sent again. */
const unset = (key: string, value: unknown) => ((['animated', 'outline', 'needlePicture'].includes(key) && value === null) || (key === 'clips' && !(value as unknown[]).length) ? undefined : value)
// Scenes are never changed in place, so each needs only one pass.
const marks = new WeakMap<Scene, string>()
function markOf(scene: Scene): string {
  let mark = marks.get(scene)
  if (!mark) marks.set(scene, mark = `${DRAWING}-${crc32(new TextEncoder().encode(JSON.stringify(scene, unset))).toString(16)}`)
  return mark
}
export const sentMark = (d: Named): Sent => ({ id: d.id, mark: markOf(d.scene) })

/** `none`: not there. `old`: changed since it was sent. `ready`: can be shown at once. */
export type OnGauge = { state: 'none' } | { state: 'old' | 'ready'; slot: number; showing: boolean }

export function onGauge(d: Named, info: { faces: { slot: number; name: string }[]; current: number } | null, sent: SentList): OnGauge {
  const name = faceName(d.name)
  const there = info?.faces.find((f) => f.name === name)
  const last = Object.hasOwn(sent, name) ? sent[name] : undefined
  // Another face of the same name does not count as this one.
  if (!there || (last && last.id !== d.id)) return { state: 'none' }
  return { state: last?.mark === markOf(d.scene) ? 'ready' : 'old', slot: there.slot, showing: there.slot === info!.current }
}
