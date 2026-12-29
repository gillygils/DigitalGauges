import { useCallback, useRef, useState } from 'react'
import { openBluetooth } from '../link/bluetooth.ts'
import { GaugeLink, LockedError, type GaugeInfo } from '../link/link.ts'
import { openUsb } from '../link/usb.ts'

const LOST = 'The connection to the gauge was lost. Connect again to continue.'

export type Way = 'bluetooth' | 'usb'
export interface Note { text: string; bad: boolean }

/** The connected gauge. It stays connected while other pages are open. */
export function useGauge() {
  const link = useRef<GaugeLink | null>(null)
  const working = useRef(false)
  const [info, setInfo] = useState<GaugeInfo | null>(null)
  /** Waiting for the user to type the code on the gauge's screen. */
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [note, setNote] = useState<Note | null>(null)

  /** Runs one job at a time, and shows its result or what went wrong. */
  const run = useCallback(async (start: string, job: () => Promise<string | null>) => {
    if (working.current) return
    working.current = true
    setBusy(true)
    setNote(start ? { text: start, bad: false } : null)
    try {
      const text = await job()
      setNote(text ? { text, bad: false } : null)
    } catch (e) {
      // Closing the browser's own list of gauges is not a mistake.
      setNote((e as Error).name === 'NotFoundError' ? null : { text: (e as Error).message, bad: true })
    }
    setProgress(null)
    setBusy(false)
    working.current = false
  }, [])

  const connect = (way: Way) => run('Connecting...', async () => {
    const next = new GaugeLink(await (way === 'usb' ? openUsb() : openBluetooth()))
    const watch = (text: string) => {
      link.current = next
      next.onClose = () => {
        link.current = null
        setInfo(null)
        setLocked(false)
        setNote({ text, bad: true })
      }
    }
    try {
      const found = await (way === 'usb' ? next.hello(10) : next.hello(3, 4000))
      watch(LOST)
      setInfo(found)
      return null
    } catch (e) {
      if (e instanceof LockedError) {
        watch('The gauge disconnected. A code lasts one minute. Connect again to get a new one.')
        setLocked(true)
        return null
      }
      await next.close().catch(() => {})
      throw e
    }
  })

  const unlock = (code: string) => run('Checking the code...', async () => {
    const l = link.current
    if (!l) throw new Error('The gauge is not connected.')
    try {
      await l.unlock(code)
      const found = await l.hello(2, 4000)
      l.onClose = () => {
        link.current = null
        setInfo(null)
        setNote({ text: LOST, bad: true })
      }
      setInfo(found)
      return null
    } catch (e) {
      // The gauge hangs up after a wrong code, which must not hide the reason.
      l.onClose = () => {}
      link.current = null
      await l.close().catch(() => {})
      throw /not the code/.test((e as Error).message)
        ? new Error('That is not the code. Connect again for a new one. After three wrong codes, restart the gauge.') : e
    } finally {
      setLocked(false)
    }
  })

  const disconnect = () => run('', async () => {
    const old = link.current
    link.current = null
    setInfo(null)
    setLocked(false)
    await old?.close()
    return null
  })

  /** Does something on the gauge, then reads its list again. */
  const act = (start: string, job: (l: GaugeLink, i: GaugeInfo, progress: (share: number) => void) => Promise<string | null>) => run(start, async () => {
    const l = link.current
    if (!l || !info) throw new Error('The gauge is not connected.')
    const text = await job(l, info, setProgress)
    setInfo(await l.info())
    return text
  })

  return { info, locked, unlock, busy, progress, note, setNote, connect, disconnect, act }
}
export type Gauge = ReturnType<typeof useGauge>
