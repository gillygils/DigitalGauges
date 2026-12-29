// Remembers what was sent to the gauge, in this browser.
import type { Sent, SentList } from '../gauge/match.ts'

const KEY = 'gauge-studio.sent'

export function readSent(): SentList {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}
export function writeSent(list: SentList, name: string, sent: Sent): SentList {
  const next = { ...list, [name]: sent }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* it is only sent again later */ }
  return next
}
