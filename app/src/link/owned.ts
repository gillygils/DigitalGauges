// The gauges a person has, as this app knows them.
import type { SentList } from '../gauge/match.ts'

export interface Owned {
  /** The board's own id, or what stood in for it before its firmware had one. */
  id: string
  /** How the connection knew it, to recognize it after a firmware update. */
  key: string
  name: string
  /** The last of the user's faces it showed. */
  face: string | null
  /** What it was sent, by the name on the gauge. */
  sent: SentList
}

/** Finds the gauge that just connected, or adds it. */
export function meet(list: Owned[], info: { id?: string; name?: string }, key: string): { list: Owned[]; id: string; isNew: boolean } {
  const id = info.id || key
  // An older entry under the stand-in id is the same gauge with newer firmware.
  const at = list.findIndex((g) => g.id === id || (!!info.id && g.id === key && key !== 'usb'))
  const known = at < 0 ? null : list[at]
  // A name given before the firmware could keep one stays, until the gauge has its own.
  const plain = !info.name || /^Gauge-[0-9A-F]{4}$/.test(info.name)
  const next: Owned = { id, key, name: (!plain || !known ? info.name : known.name) || known?.name || (key.startsWith('Gauge-') ? key : 'My gauge'), face: known?.face ?? null, sent: known?.sent ?? {} }
  return { list: known ? list.map((g, i) => (i === at ? next : g)) : [...list, next], id, isNew: !known }
}

/** Leaves out entries that are not usable. */
export function readOwned(text: string | null): Owned[] {
  try {
    const raw = JSON.parse(text ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((g) => typeof g?.id === 'string' && typeof g.key === 'string' && typeof g.name === 'string')
      .map((g) => ({ id: g.id, key: g.key, name: g.name, face: typeof g.face === 'string' ? g.face : null, sent: g.sent && typeof g.sent === 'object' && !Array.isArray(g.sent) ? g.sent : {} }))
  } catch {
    return []
  }
}
