import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { checkScene } from '../gauge/checks.ts'
import type { Design } from '../gauge/design.ts'
import { emptyFace } from '../gauge/edit.ts'
import type { Collection, GalleryFace } from '../gauge/gallery.ts'
import { onGauge } from '../gauge/match.ts'
import { activeReadings, defaultScene, type Theme } from '../gauge/scene.ts'
import { packSetup, sameSetup, unpackSetup } from '../sensors/setup.ts'
import { ConnectSheet } from './Connect.tsx'
import { FacesPage } from './FacesPage.tsx'
import { GalleryPage } from './GalleryPage.tsx'
import { GaugePage, type SetupState } from './GaugePage.tsx'
import { Icon } from './icons.tsx'
import { useImage } from './images.ts'
import { Sensors } from './Sensors.tsx'
import { Settings } from './Settings.tsx'
import { Stage } from './Stage.tsx'
import type { Stored } from './store.ts'
import { ThisFace } from './ThisFace.tsx'
import { useFaces } from './useFaces.ts'
import { useGauge } from './useGauge.ts'
import { useScene } from './useScene.ts'
import { useSetup } from './useSetup.ts'

type Tab = 'faces' | 'sensors' | 'gauge'
/** A page opened from the Faces tab, with a way back. */
type Inside = { kind: 'edit' } | { kind: 'gallery'; collection: Collection; face: GalleryFace }
const TABS: { id: Tab; name: string }[] = [{ id: 'faces', name: 'Faces' }, { id: 'sensors', name: 'Sensors' }, { id: 'gauge', name: 'Gauge' }]

export function App() {
  const { id, name, load, rename, scene, edit, saved, undo, redo, canUndo, canRedo } = useScene()
  const current = useMemo<Stored>(() => ({ id, name, scene }), [id, name, scene])
  const faces = useFaces(current, saved, load)
  const car = useSetup()
  const gauge = useGauge()
  const { info, busy, note, setNote, setupText } = gauge
  const [tab, setTab] = useState<Tab>('faces')
  const [inside, setInside] = useState<Inside | null>(null)
  const [connecting, setConnecting] = useState(false)
  /** The face to show as soon as the gauge is connected. */
  const waiting = useRef<string | null>(null)

  const [theme, setTheme] = useState<Theme>('day')
  const [picked, setPicked] = useState(0)
  const selected = Math.min(picked, activeReadings(scene).length - 1)
  const [picks, setPicks] = useState<number | null>(null)
  // Undo can remove the selected part.
  const part = scene.kind === 'custom' ? scene.custom?.items.find((it) => it.id === picks) ?? null : null
  const pickPart = useCallback((id: number | null, reading?: number) => {
    setPicks(id)
    if (reading !== undefined) setPicked(reading)
  }, [])
  const image = useImage(scene.image)
  const [warnings, setWarnings] = useState<string[]>([])
  const editing = inside?.kind === 'edit'

  useEffect(() => {
    if (!editing) return
    const t = setTimeout(() => setWarnings(checkScene(scene, image)), 150)
    return () => clearTimeout(t)
  }, [scene, image, editing])

  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el instanceof HTMLInputElement && !['range', 'checkbox', 'color', 'file'].includes(el.type)
      if (typing || !(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, editing])

  // The phone's own back gesture closes an inside page instead of leaving the app.
  const listAt = useRef(0)
  useEffect(() => {
    const onBack = () => {
      setInside(null)
      requestAnimationFrame(() => window.scrollTo(0, listAt.current))
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  const goInside = (to: Inside) => {
    if (inside) history.replaceState({ inside: true }, '')
    else {
      listAt.current = window.scrollY
      history.pushState({ inside: true }, '')
    }
    setInside(to)
    window.scrollTo(0, 0)
  }
  const back = () => history.back()

  // Good news goes away by itself.
  useEffect(() => {
    if (!note || note.bad || busy) return
    const t = setTimeout(() => setNote(null), 5000)
    return () => clearTimeout(t)
  }, [note, busy, setNote])

  // A phone that falls asleep would drop the connection in the middle.
  useEffect(() => {
    if (!busy || !info || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, over = false
    navigator.wakeLock.request('screen').then((l) => { if (over) l.release(); else lock = l }, () => {})
    return () => { over = true; lock?.release() }
  }, [busy, info])

  const attempt = async (job: () => string | null | Promise<string | null>) => {
    try {
      const text = await job()
      setNote(text ? { text, bad: false } : null)
      return true
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true })
      return false
    }
  }
  const show = (d: Stored) => {
    if (info) return void gauge.showFace(d)
    waiting.current = d.id
    setNote(null)
    setConnecting(true)
  }
  useEffect(() => {
    if (!info || busy || !waiting.current) return
    const d = faces.list.find((f) => f.id === waiting.current)
    waiting.current = null
    if (d) gauge.showFace(d)
  })

  const openFace = (d: Stored) => attempt(() => {
    faces.open(d)
    pickPart(null, 0)
    goInside({ kind: 'edit' })
    return null
  })
  /** Adds a face. From the gallery it also goes on the gauge, like picking a watch face. */
  const addFace = (d: Design, showIt: boolean) => attempt(() => {
    const added = faces.add([d])
    pickPart(null, 0)
    goInside({ kind: 'edit' })
    if (showIt && info) gauge.showFace(added)
    return `Added "${added.name}" to My Faces.`
  })
  const deleteFace = () => {
    faces.remove(() => ({ name: 'My gauge', scene: defaultScene() }))
    setNote({ text: `Deleted "${name}".`, bad: false })
    back()
  }

  const setupState = useMemo<SetupState>(() => {
    if (!info || setupText === null) return { same: true, demo: false, theirs: null }
    try {
      const theirs = unpackSetup(setupText)
      return { same: sameSetup(theirs, car.setup), demo: info.demo ?? JSON.parse(setupText).demo === true, theirs }
    } catch {
      return { same: false, demo: false, theirs: null }
    }
  }, [info, setupText, car.setup])
  const noSetup = !car.setup.sensors.length && car.setup.car === 'off'
  const tip = !info ? null : !setupState.same ? (noSetup && setupState.theirs
    ? <Tip text="The gauge has a sensor setup that is not in this app." action="Use it" disabled={busy} onClick={() => car.setSetup(setupState.theirs!)} />
    : <Tip text="Your sensor setup is not on the gauge yet." action="Send it" disabled={busy} onClick={() => gauge.sendSetup(packSetup(car.setup))} />)
    : setupState.demo && tab === 'faces' ? <Tip text={`The gauge is in demo mode, so its readings are made up.${noSetup ? ' Set up your sensors to see real ones.' : ''}`} action={noSetup ? 'Sensors' : 'Turn off'} disabled={busy}
      onClick={() => (noSetup ? setTab('sensors') : gauge.act('', async (l) => { await l.demo(false); return null }))} /> : null

  const there = onGauge(current, info, gauge.sent)
  const upToDate = there.state === 'ready' && there.showing
  const showLabel = gauge.moving === id && busy ? 'Wait...' : upToDate ? 'Showing' : there.state !== 'none' && there.showing ? 'Update' : 'Show'
  // The connection page and the sheet have their own place for messages.
  const quiet = connecting || (!inside && tab === 'gauge' && !info)

  return (
    <div className={`app ${editing ? 'edit-page' : 'list-page'}`}>
      <header>
        {inside ? <>
          <div className="buttons title">
            <button className="round" aria-label="Back to Faces" onClick={back}><Icon name="back" /></button>
            <h1>{editing ? name : 'Face Gallery'}</h1>
          </div>
          {editing && <div className="buttons">
            <button className="round" aria-label="Undo" title="Undo" onClick={undo} disabled={!canUndo}><Icon name="undo" /></button>
            <button className="round" aria-label="Redo" title="Redo" onClick={redo} disabled={!canRedo}><Icon name="redo" /></button>
            <button className="btn main" aria-label={upToDate ? 'Showing on the gauge' : `${showLabel} on the gauge`} disabled={busy || upToDate} onClick={() => show(current)}>{showLabel}</button>
          </div>}
        </> : <>
          <h1>{TABS.find((t) => t.id === tab)!.name}</h1>
          <nav aria-label="Tabs">
            {TABS.map((t) => (
              <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { setTab(t.id); window.scrollTo(0, 0) }}>
                <Icon name={t.id} />{t.name}
              </button>
            ))}
          </nav>
          <button className={info ? 'btn link on' : 'btn link'} onClick={() => (info ? setTab('gauge') : setConnecting(true))}>
            <i aria-hidden="true" />{info ? 'Connected' : gauge.locked ? 'Enter code' : 'Connect'}
          </button>
        </>}
      </header>
      {!saved && <p className="banner" role="alert">"{name}" could not be saved in the browser. It will be lost when you close the page. Save it to a file.</p>}

      {editing ? <main>
        <Stage scene={scene} image={image} theme={theme} onTheme={setTheme} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} edit={edit} />
        <Settings scene={scene} image={image} theme={theme} edit={edit} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} warnings={warnings}>
          <ThisFace key={id} face={current} image={image} onRename={rename} onKept={faces.keptInFile} attempt={attempt} onDelete={deleteFace}
            onCopy={() => attempt(() => { const d = faces.add([current]); pickPart(null, 0); window.scrollTo(0, 0); return `Made a copy. You are now changing "${d.name}".` })} />
        </Settings>
      </main>
        : inside?.kind === 'gallery' ? <GalleryPage collection={inside.collection} start={inside.face} connected={!!info} busy={busy} onAdd={(d) => addFace(d, true)} />
        : tab === 'faces' ? <FacesPage faces={faces} gauge={gauge} attempt={attempt} onOpen={openFace} onShow={show}
          onNew={() => addFace({ name: 'New face', scene: { ...defaultScene(), kind: 'custom', custom: emptyFace() } }, false)}
          onPick={(collection, face) => goInside({ kind: 'gallery', collection, face })}>{tip}</FacesPage>
        : tab === 'sensors' ? <Sensors {...car}>{tip}</Sensors>
        : <GaugePage gauge={gauge} setup={car.setup} setSetup={car.setSetup} setupState={setupState} />}

      {note && !quiet && <div className={inside ? 'toast low' : 'toast'}>
        <p className={note.bad ? 'bad' : undefined} role={note.bad ? 'alert' : 'status'}>{note.text}</p>
        {!busy && <button aria-label="Close message" onClick={() => setNote(null)}><Icon name="close" /></button>}
        {gauge.progress !== null && <progress value={gauge.progress} aria-label="Sent" />}
      </div>}
      {connecting && <ConnectSheet gauge={gauge} onClose={() => {
        setConnecting(false)
        if (!info) waiting.current = null
      }} />}
    </div>
  )
}

function Tip({ text, action, disabled, onClick }: { text: string; action: string; disabled?: boolean; onClick: () => void }) {
  return <div className="tip"><p>{text}</p><button className="btn main" disabled={disabled} onClick={onClick}>{action}</button></div>
}
