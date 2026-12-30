// Which reading goes in which place on a ready-made face. A choice stays when
// the user looks at another face, and no reading is on a face twice.
import { SOURCES, type Shows, type UsualId } from './sources.ts'

/** What the user chose, by place. Null where they have not. */
export type Picks = (Shows | null)[]

/** What each place shows: the user's choice, or else what the face came with. */
export function fill(own: UsualId[], picks: Picks): Shows[] {
  const out: (Shows | null)[] = own.map((_, i) => picks[i] ?? null)
  const free = (id: UsualId) => !out.some((s) => s?.source === id)
  own.forEach((id, i) => { if (!out[i] && free(id)) out[i] = { source: id } })
  return out.map((s, i) => s ?? (out[i] = { source: [...own, ...SOURCES.map((x) => x.id)].find(free)! }))
}

/** Puts a reading in a place. If it was in another place, the two swap. */
export function choose(own: UsualId[], picks: Picks, place: number, now: Shows): Picks {
  const shown = fill(own, picks)
  const next: Picks = Array.from({ length: Math.max(own.length, picks.length) }, (_, i) => picks[i] ?? null)
  // A choice for a place that this face does not have must not come back as a second one.
  for (let i = own.length; i < next.length; i++) if (next[i]?.source === now.source) next[i] = null
  const from = shown.findIndex((s) => s.source === now.source)
  if (from >= 0 && from !== place) next[from] = shown[place]
  next[place] = now
  return next
}

/** Whether a face shows only what it came with. */
export const isOriginal = (own: UsualId[], shows: Shows[]): boolean => own.every((id, i) => shows[i].source === id)
