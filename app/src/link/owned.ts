// The gauges a person has, as this app knows them.
import type { SentList } from '../gauge/match.ts'
import { emptySetup, packSetup, unpackSetup, type CarSetup } from '../sensors/setup.ts'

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
  /** What is wired to it. Null until the app has seen it. */
  setup: CarSetup | null
}

/** Finds the gauge that just connected, or adds it. */
export function meet(list: Owned[], info: { id?: string; name?: string }, key: string): { list: Owned[]; id: string; isNew: boolean } {
  const id = info.id || key
  // An older entry under the stand-in id is the same gauge with newer firmware.
  const at = list.findIndex((g) => g.id === id || (!!info.id && g.id === key && key !== 'usb'))
  const known = at < 0 ? null : list[at]
  // A name given before the firmware could keep one stays, until the gauge has its own.
  const plain = !info.name || /^Gauge-[0-9A-F]{4}$/.test(info.name)
  const next: Owned = { id, key, name: (!plain || !known ? info.name : known.name) || known?.name || (key.startsWith('Gauge-') ? key : 'My gauge'), face: known?.face ?? null, sent: known?.sent ?? {}, setup: known?.setup ?? null }
  return { list: known ? list.map((g, i) => (i === at ? next : g)) : [...list, next], id, isNew: !known }
}

const isEmpty = (s: CarSetup) => !s.sensors.length && s.car === 'off' && !s.signals.length && !s.messages.length

/** The setup to start with for a gauge the app has none for: what the app had for all gauges before, or what the gauge has. */
export function firstSetup(onGauge: string | null, before: CarSetup | null): CarSetup {
  if (before && !isEmpty(before)) return before
  try {
    return unpackSetup(onGauge ?? '')
  } catch {
    return emptySetup()
  }
}

export const writeOwned = (list: Owned[]): string => JSON.stringify(list.map((g) => ({ ...g, setup: g.setup && packSetup(g.setup) })))

const readSetup = (text: unknown): CarSetup | null => {
  try { return typeof text === 'string' ? unpackSetup(text) : null } catch { return null }
}

/** Leaves out entries that are not usable. */
export function readOwned(text: string | null): Owned[] {
  try {
    const raw = JSON.parse(text ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((g) => typeof g?.id === 'string' && typeof g.key === 'string' && typeof g.name === 'string')
      .map((g) => ({ id: g.id, key: g.key, name: g.name, face: typeof g.face === 'string' ? g.face : null, sent: g.sent && typeof g.sent === 'object' && !Array.isArray(g.sent) ? g.sent : {}, setup: readSetup(g.setup) }))
  } catch {
    return []
  }
}
