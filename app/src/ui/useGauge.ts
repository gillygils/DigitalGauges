import { useCallback, useRef, useState } from 'react'
import { openBluetooth } from '../link/bluetooth.ts'
import { GaugeLink, type GaugeInfo } from '../link/link.ts'
import { openUsb } from '../link/usb.ts'

export type Way = 'bluetooth' | 'usb'
export interface Note { text: string; bad: boolean }

/** The connected gauge. It stays connected while other pages are open. */
export function useGauge() {
  const link = useRef<GaugeLink | null>(null)
  const working = useRef(false)
  const [info, setInfo] = useState<GaugeInfo | null>(null)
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
    try {
      const found = await next.hello(way === 'usb' ? 10 : 4)
      next.onClose = () => {
        link.current = null
        setInfo(null)
        setNote({ text: 'The connection to the gauge was lost. Connect again to continue.', bad: true })
      }
      link.current = next
      setInfo(found)
      return null
    } catch (e) {
      await next.close().catch(() => {})
      throw e
    }
  })

  const disconnect = () => run('', async () => {
    const old = link.current
    link.current = null
    setInfo(null)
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

  return { info, busy, progress, note, setNote, connect, disconnect, act }
}
export type Gauge = ReturnType<typeof useGauge>
