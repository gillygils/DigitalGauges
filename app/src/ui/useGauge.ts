import { useCallback, useRef, useState } from 'react'
import { openBluetooth } from '../link/bluetooth.ts'
import { GaugeLink, LockedError, type GaugeInfo } from '../link/link.ts'
import { openUsb } from '../link/usb.ts'
import { exportFace, faceName, faceProblem, olderGauge } from '../gauge/face.ts'
import { onGauge, sentMark } from '../gauge/match.ts'
import { decodeImage } from './decode.ts'
import { readSent, writeSent } from './sent.ts'
import type { Stored } from './store.ts'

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
  /** The sensor setup on the gauge, as it sent it. */
  const [setupText, setSetupText] = useState<string | null>(null)
  const [sent, setSent] = useState(readSent)
  /** The face being sent or shown. */
  const [moving, setMoving] = useState<string | null>(null)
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

  /** What to know about the gauge once it answers. */
  const greet = async (l: GaugeLink, found: GaugeInfo) => {
    setSetupText(await l.readSetup().catch(() => null))
    setInfo(found)
  }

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
      await greet(next, found)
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
      await greet(l, found)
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

  /** Puts a face on the gauge's screen, and sends it first if the gauge does not have it as it is now. */
  const showFace = async (d: Stored) => {
    setMoving(d.id)
    await act('', async (l, i, progress) => {
      const there = onGauge(d, i, sent)
      if (there.state === 'ready') {
        if (!there.showing) await l.show(there.slot)
        return null
      }
      const problem = faceProblem(d.scene)
      if (problem) throw new Error(problem)
      const older = olderGauge(d.scene, i.warnStyles)
      if (older === 'refuses') throw new Error('This face has more color ranges than the program on your gauge can take. Update the gauge program, or use fewer ranges.')
      // The gauge needs an empty place even to replace a face.
      if (i.faces.length >= i.slots) throw new Error('The gauge is full. Remove a face from it on the Gauge tab first.')
      setNote({ text: `Sending "${d.name}". Keep this page open.`, bad: false })
      progress(0)
      const image = d.scene.image ? await decodeImage(d.scene.image) : null
      // Lets the page show the message before the drawing starts.
      await new Promise((done) => setTimeout(done, 30))
      await l.sendFace(exportFace(d.name, d.scene, image), i, (share) => {
        progress(share)
        if (share === 1) setNote({ text: 'Saving. The gauge goes dark for a few seconds.', bad: false })
      })
      setSent((list) => writeSent(list, faceName(d.name), sentMark(d)))
      return `"${d.name}" is on the gauge.${older === 'plain' ? ' Its program is older, so bars change color all at once. Update the gauge program to see them as in the app.' : ''}`
    })
    setMoving(null)
  }

  const sendSetup = (text: string) => act('Sending the sensor setup...', async (l, _i, progress) => {
    await l.sendSetup(text, progress)
    setSetupText(text)
    return 'The gauge has your sensor setup.'
  })

  return { sent, moving, setupText, showFace, sendSetup, info, locked, unlock, busy, progress, note, setNote, connect, disconnect, act }
}
export type Gauge = ReturnType<typeof useGauge>
