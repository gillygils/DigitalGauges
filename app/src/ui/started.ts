// Whether the guided first setup has been done in this browser.
import { readDesigns } from './store.ts'

const KEY = 'gauge-studio.started'

/** Someone who already has faces here used the app before there was a guided setup. */
export function needsStart(): boolean {
  try {
    const was = localStorage.getItem(KEY)
    if (was) return was === 'no'
    const isNew = !readDesigns(localStorage).length && !localStorage.getItem('gauge-studio.scene')
    // Closing the page halfway starts it again.
    localStorage.setItem(KEY, isNew ? 'no' : 'yes')
    return isNew
  } catch {
    return false
  }
}
export function finishStart(): void {
  try { localStorage.setItem(KEY, 'yes') } catch { /* it is offered again next time */ }
}
