import { useCallback, useEffect, useRef, useState } from 'react'
import { openBluetooth } from '../link/bluetooth.ts'
import { GaugeLink, LockedError, gaugeName, type GaugeInfo } from '../link/link.ts'
import { openUsb } from '../link/usb.ts'
import { exportFace, faceName, faceProblem, plainBars, plainNumbers, tooNew } from '../gauge/face.ts'
import { onGauge, sentMark } from '../gauge/match.ts'
import { decodeImage } from './decode.ts'
import { firstSetup, meet, readOwned, writeOwned, type Owned } from '../link/owned.ts'
import { emptySetup, needsBits, packSetup, setupReadings, unpackSetup, whereFrom, withKlineOf, type CarSetup } from '../sensors/setup.ts'
import { activeReadings } from '../gauge/scene.ts'
import { sourceOf } from '../gauge/sources.ts'
import { tooOldFor } from '../link/version.ts'
import { demo } from '../demo/demo.ts'
import type { Stored } from './store.ts'

const LOST = 'The connection to the gauge was lost. Connect again to continue.'

const KEY = 'gauge-studio.gauges'
/** Before each gauge had its own sensor setup, all of them shared this one. */
const OLD_SETUP = 'gauge-studio.setup'
/** Takes it out, so that only the first gauge to connect gets it. */
function takeOldSetup(): CarSetup | null {
  try {
    const text = localStorage.getItem(OLD_SETUP)
    localStorage.removeItem(OLD_SETUP)
    return text ? unpackSetup(text) : null
  } catch {
    return null
  }
}
const load = (): Owned[] => {
  try { return readOwned(localStorage.getItem(KEY)) } catch { return [] }
}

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
  /** Every gauge the user has connected to, and which of them is connected now. */
  const [owned, setOwned] = useState(load)
  const [listSaved, setListSaved] = useState(true)
  const [hereId, setHereId] = useState<string | null>(null)
  /** Just connected for the first time, so it could use a name. */
  const [met, setMet] = useState(false)
  const here = info ? owned.find((g) => g.id === hereId) ?? null : null
  const ownedNow = useRef(owned)
  ownedNow.current = owned
  useEffect(() => {
    try { localStorage.setItem(KEY, writeOwned(owned)); setListSaved(true) } catch { setListSaved(false) }
  }, [owned])
  const change = (id: string | null, patch: (g: Owned) => Partial<Owned>) => setOwned((all) => all.map((g) => (g.id === id ? { ...g, ...patch(g) } : g)))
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
    const met = meet(ownedNow.current, found, l.key ?? 'usb')
    ownedNow.current = met.list
    setOwned(met.list)
    setHereId(met.id)
    setMet(met.isNew)
    const text = await l.readSetup().catch(() => null)
    setSetupText(text)
    const first = met.list.find((g) => g.id === met.id)!.setup ? null : firstSetup(text, takeOldSetup())
    change(met.id, (g) => ({ setup: withKlineOf(g.setup ?? first ?? emptySetup(), text) }))
    setInfo(found)
  }

  /** Connects to any gauge, or to the one with `key` without choosing again if it can. Lets go of the one before. */
  const connect = (way: Way, key?: string) => run('Connecting...', async () => {
    const old = link.current
    if (old) {
      link.current = null
      setInfo(null)
      setLocked(false)
      await old.close().catch(() => {})
    }
    const next = new GaugeLink(await (way === 'usb' ? openUsb() : openBluetooth(key)))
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
      const there = onGauge(d, i, here?.sent ?? {})
      if (there.state === 'ready') {
        if (!there.showing) await l.show(there.slot)
        change(hereId, () => ({ face: d.id }))
        return null
      }
      const problem = faceProblem(d.scene)
      if (problem) throw new Error(problem)
      const old = tooNew(d.scene, i) ?? tooOldFor(i, activeReadings(d.scene))
      if (old) throw new Error(old)
      // The gauge needs an empty place even to replace a face.
      if (i.faces.length >= i.slots) throw new Error('The gauge is full. Remove a face from it on the Gauge tab first.')
      setNote({ text: `Sending "${d.name}". Keep this page open.`, bad: false })
      progress(0)
      const image = d.scene.image ? await decodeImage(d.scene.image) : null
      // Lets the page show the message before the drawing starts.
      await new Promise((done) => setTimeout(done, 30))
      await l.sendFace(exportFace(d.name, d.scene, image, i), i, (share) => {
        progress(share)
        if (share === 1) setNote({ text: 'Saving. The gauge goes dark for a few seconds.', bad: false })
      })
      demo?.keep(faceName(d.name), { scene: d.scene, image })
      change(hereId, (g) => ({ face: d.id, sent: { ...g.sent, [faceName(d.name)]: sentMark(d) } }))
      const unset = activeReadings(d.scene).find((r) => r.custom && whereFrom(here?.setup ?? emptySetup(), r.source) === 'Nothing yet')
      return `"${d.name}" is on the gauge.${unset ? ` It cannot read "${sourceOf(unset).name}" yet. Say where it comes from in this gauge's sensors.` : ''}${plainBars(d.scene, i) ? ' Its program is older, so bars change color all at once. Update the gauge program to see them as in the app.' : ''}${plainNumbers(d.scene, i) ? ' Its program is older, so the live number has no outline. Update the gauge program to see it.' : ''}`
    })
    setMoving(null)
  }

  /** Names a gauge. The board keeps the name too when its firmware can. */
  const rename = async (id: string, text: string) => {
    const name = gaugeName(text)
    if (!name) return
    if (id !== hereId || !info) return change(id, () => ({ name }))
    if (info.name === undefined) {
      change(id, () => ({ name }))
      return
    }
    await act('', async (l) => {
      await l.rename(name)
      change(id, () => ({ name }))
      return null
    })
  }
  /** Changes every gauge's sensors, here in the app. */
  const setAllSetups = (make: (s: CarSetup) => CarSetup) => setOwned((all) => all.map((g) => (g.setup ? { ...g, setup: make(g.setup) } : g)))
  const forget = (id: string) => setOwned((all) => all.filter((g) => g.id !== id))

  const setSetup = (id: string, make: (s: CarSetup) => CarSetup) => change(id, (g) => ({ setup: make(g.setup ?? emptySetup()) }))
  /** Puts the connected gauge's own setup on it. */
  const sendSetup = () => putSetup(here?.setup ?? emptySetup(), 'Saving the sensors. The gauge goes dark for a moment.', `Saved the sensors on "${here?.name}".`)
  /** Puts any setup on it. The result says whether it worked. */
  const putSetup = async (setup: CarSetup, start: string, done: string | null): Promise<boolean> => {
    let ok = false
    await act(start, async (l, i, progress) => {
      const old = tooOldFor(i, setupReadings(setup)) ?? (needsBits(setup) && !i.extras?.includes('canbits') ? 'The program on your gauge is too old for a value of a few bits. It needs version 1.6.0 or newer. Update the gauge program.' : null)
      if (old) throw new Error(old)
      const text = packSetup(setup)
      await l.sendSetup(text, progress)
      setSetupText(text)
      ok = true
      return done
    })
    return ok
  }
  /** Hears the car's messages until the returned function is called. `live` says whether to ask for the state too. */
  const hear = useCallback((onLine: (line: string) => void, live: () => boolean) => {
    const l = link.current
    if (!l) return () => {}
    l.onReport = onLine
    const ask = () => { l.hear(true, live()).catch(() => {}) }
    ask()
    const again = setInterval(ask, 2000)
    return () => { clearInterval(again); l.onReport = () => {}; l.hear(false, false).catch(() => {}) }
  }, [])

  return { listSaved, setSetup, setAllSetups, met, greeted: () => setMet(false), owned, here, sent: here?.sent ?? {}, rename, forget, putSetup, hear, moving, setupText, showFace, sendSetup, info, locked, unlock, busy, progress, note, setNote, connect, disconnect, act }
}
export type Gauge = ReturnType<typeof useGauge>
