import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { checkScene } from '../gauge/checks.ts'
import type { Design } from '../gauge/design.ts'
import { emptyFace } from '../gauge/edit.ts'
import { GALLERY, galleryName, ownShows, type Collection, type GalleryFace } from '../gauge/gallery.ts'
import type { Picks } from '../gauge/picks.ts'
import { onGauge } from '../gauge/match.ts'
import { activeReadings, customIn, defaultReading, defaultScene, editReading, replaceCustom, type Scene, type Theme } from '../gauge/scene.ts'
import { mergeCustom, type CustomReading } from '../gauge/custom.ts'
import type { Shows, UsualId } from '../gauge/sources.ts'
import type { Owned } from '../link/owned.ts'
import { SENSOR_SOURCES, addSensor, emptySetup, removeSource, replaceInSetup, sameSetup, setupReadings, setupTooBig, unpackSetup, type CarSetup } from '../sensors/setup.ts'
import { AnimatedSettings } from './AnimatedSettings.tsx'
import { ConnectSheet } from './Connect.tsx'
import { CustomForm, type From } from './CustomForm.tsx'
import { Finder } from './Finder.tsx'
import { FacesPage } from './FacesPage.tsx'
import { GaugePage, type SetupState } from './GaugePage.tsx'
import { GaugesPage } from './GaugesPage.tsx'
import { Icon } from './icons.tsx'
import { useImage } from './images.ts'
import { Sensors } from './Sensors.tsx'
import { Settings } from './Settings.tsx'
import { Sheet } from './Sheet.tsx'
import { Stage } from './Stage.tsx'
import { NameForm, Start, type StartStep } from './Start.tsx'
import { finishStart, needsStart } from './started.ts'
import type { Stored } from './store.ts'
import { TermsText, termsAccepted } from './Terms.tsx'
import { PickReadings } from './PickReadings.tsx'
import { ThisFace } from './ThisFace.tsx'
import { EDIT_STEPS, OBD_STEPS, SENSOR_STEPS, Tour, useSpotlight, type TourView } from './Tour.tsx'
import { SaveBar, UploadBar } from './UploadBar.tsx'
import { tooOldFor } from '../link/version.ts'
import { useCustom } from './useCustom.ts'
import { useFaces } from './useFaces.ts'
import { useGauge } from './useGauge.ts'
import { useScene } from './useScene.ts'

type Tab = 'faces' | 'gauge'
/** A page opened from a tab, with a way back. */
type Inside = { kind: 'edit' } | { kind: 'gauge' | 'sensors'; id: string }
const TABS: { id: Tab; name: string }[] = [{ id: 'faces', name: 'Faces' }, { id: 'gauge', name: 'Gauges' }]

/** A face just picked from the gallery. It is only kept if something is done with it. */
interface Fresh { id: string; name: string; scene: Scene; from: string; nameFor: (r: Shows) => string; shows: Shows }
/** These can have a sensor, but most cars give them over OBD2. */
const needsSensor = (s: UsualId) => SENSOR_SOURCES.includes(s) && s !== 'fuel_level' && s !== 'intake_temp'
/** The face the first setup starts from. */
const FIRST = 'classic/black'

export function App() {
  const [first] = useState(needsStart)
  const { id, name, load, rename, scene, edit, saved, undo, redo, canUndo, canRedo } = useScene()
  const current = useMemo<Stored>(() => ({ id, name, scene }), [id, name, scene])
  const faces = useFaces(current, saved, load)
  const gauge = useGauge()
  const { info, here, busy, note, setNote, setupText } = gauge
  const [customs, setCustoms] = useCustom(faces.list, gauge.owned)
  /** The form for a reading of the user's own. `made` gets a new one. */
  const [making, setMaking] = useState<{ start?: CustomReading; made: (c: CustomReading, from: From) => void; askFrom: boolean } | null>(null)
  /** The gallery face whose readings are being chosen, and what was chosen so far. */
  const [picking, setPicking] = useState<{ c: Collection; f: GalleryFace } | null>(null)
  const [chosen, setChosen] = useState<Picks>([])
  /** The search in the car's messages, and what for. */
  const [finding, setFinding] = useState<{ what?: Shows } | null>(null)
  const [tab, setTab] = useState<Tab>('faces')
  const [inside, setInside] = useState<Inside | null>(null)
  const [connecting, setConnecting] = useState<{ target?: Owned } | null>(null)
  /** The face to show as soon as the gauge is connected. */
  const waiting = useRef<string | null>(null)
  const [fresh, setFresh] = useState<Fresh | null>(null)
  const [reading, setReading] = useState(false)

  // The guided first setup.
  const [start, setStart] = useState<StartStep | null>(first ? 'welcome' : null)
  const [again, setAgain] = useState(false)
  const [use, setUse] = useState<UsualId>('boost')
  const [lookSeen, setLookSeen] = useState(false)
  const [swept, setSwept] = useState<[number, number] | null>(null)
  const touring = start === 'edit' || start === 'look' || start === 'sensors'
  const go = (s: StartStep) => { setStart(s); window.scrollTo(0, 0) }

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
    if (!editing || touring) return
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
  }, [undo, redo, editing, touring])

  // A gallery face keeps the name of its reading until it gets one of its own.
  const leading = activeReadings(scene)[0]
  useEffect(() => {
    if (!fresh || fresh.id !== id || fresh.shows.source === leading.source) return
    if (name === fresh.nameFor(fresh.shows)) rename(fresh.nameFor(leading))
    setFresh({ ...fresh, shows: leading })
  }, [fresh, id, leading, name, rename])

  // The phone's own back gesture closes an inside page instead of leaving the app.
  const listAt = useRef(0)
  const onBack = useRef(() => {})
  onBack.current = () => {
    if (inside?.kind === 'sensors') {
      setInside({ kind: 'gauge', id: inside.id })
      if (touring) leaveStart()
      window.scrollTo(0, 0)
      return
    }
    if (editing && fresh?.id === id) {
      // Only looked at: it does not stay in My Faces.
      if (fresh.scene === scene && fresh.name === name) faces.discard(fresh.from)
      else setNote({ text: `Saved "${name}" in My Faces.`, bad: false })
    }
    setFresh(null)
    setInside(null)
    if (touring) leaveStart()
    requestAnimationFrame(() => window.scrollTo(0, listAt.current))
  }
  useEffect(() => {
    const back = () => onBack.current()
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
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
  /** A gauge's sensors are one level below its settings. */
  const openSensors = (id: string) => {
    if (inside?.kind !== 'gauge') goInside({ kind: 'gauge', id })
    history.pushState({ inside: true }, '')
    setInside({ kind: 'sensors', id })
    window.scrollTo(0, 0)
  }
  const back = () => history.back()
  /** Out of every inside page at once. */
  const home = () => {
    history.replaceState(null, '')
    setInside(null)
    setTab('faces')
    window.scrollTo(0, 0)
  }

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
    if (fresh?.id === d.id) setFresh(null)
    if (info) return void gauge.showFace(d)
    waiting.current = d.id
    setNote(null)
    setConnecting({})
  }
  useEffect(() => {
    if (!info || busy || !waiting.current) return
    const d = faces.list.find((f) => f.id === waiting.current)
    waiting.current = null
    if (d) gauge.showFace(d)
  })

  /** The gauge whose sensors to save as soon as it is connected. */
  const saving = useRef<string | null>(null)
  useEffect(() => {
    // Another gauge can still be connected while the sheet is open.
    if (!info || busy || connecting || !saving.current || !here) return
    const right = saving.current === here.id
    saving.current = null
    if (right) gauge.sendSetup()
    else setNote({ text: `That was "${here.name}", so nothing was saved. Connect to the right gauge and try again.`, bad: true })
  })
  const saveSensors = (g: Owned) => {
    if (here?.id === g.id) return void gauge.sendSetup()
    saving.current = g.id
    setNote(null)
    setConnecting({ target: g })
  }

  // In the setup, moving on from connecting happens by itself.
  useEffect(() => { if (start === 'connect' && info) setStart('name') }, [start, info])

  const openFace = (d: Stored) => attempt(() => {
    faces.open(d)
    pickPart(null, 0)
    goInside({ kind: 'edit' })
    return null
  })
  const addFace = (d: Design) => {
    const added = faces.add([d])
    pickPart(null, 0)
    setTheme('day')
    goInside({ kind: 'edit' })
    return added
  }
  /** Opens a gallery face in the editor, ready to change and upload. */
  const pickFace = (c: Collection, f: GalleryFace, picked: Shows[], called?: string) => attempt(() => {
    const scene = f.build(picked)
    const from = id
    const nameFor = (r: Shows) => called ?? galleryName(c, f, [r])
    const added = addFace({ name: called ?? galleryName(c, f, picked), scene })
    // `name` can have a number after it, and then it stays.
    setFresh({ id: added.id, name: added.name, scene, from, shows: activeReadings(scene)[0], nameFor: f.places.length === 1 ? nameFor : () => added.name })
    return null
  })
  /** A large number on an empty face, at the place where an animation is added. */
  const ownAnimation = () => {
    const c = GALLERY.find((x) => x.id === 'digital')!, f = c.faces.find((x) => x.id === 'plain')!
    pickFace(c, f, ownShows(f), 'My animation')
    setTimeout(() => document.querySelector('[data-tour="own-animation"]')?.scrollIntoView({ block: 'center' }), 100)
  }
  /** In the editor, a new reading replaces the one being edited. */
  const customInFace = (start?: CustomReading) => setMaking({ start, askFrom: false, made: (c) => edit((s) => editReading(s, selected, (r) =>
    ({ ...defaultReading(c.id, c), font: r.font, bar: r.bar, warnBar: r.warnBar, fixedNumber: r.fixedNumber }))) })
  const saveCustom = (c: CustomReading, from: From) => {
    const { start, made } = making!
    setMaking(null)
    if (!start) {
      setCustoms((all) => mergeCustom(all, [c]))
      return made(c, from)
    }
    // Every face and gauge keeps its own copy.
    attempt(() => {
      faces.update((s) => replaceCustom(s, start, c))
      gauge.setAllSetups((s) => replaceInSetup(s, start, c))
      setCustoms((all) => all.map((o) => (o.id === start.id ? c : o)))
      return null
    })
  }
  const deleteCustom = (c: CustomReading) => {
    setMaking(null)
    gauge.setAllSetups((s) => removeSource(s, c.id))
    setCustoms((all) => all.filter((o) => o.id !== c.id))
  }
  const deleteFace = () => {
    faces.remove(() => ({ name: 'My gauge', scene: defaultScene() }))
    setFresh(null)
    setNote({ text: `Deleted "${name}".`, bad: false })
    back()
  }

  function leaveStart() {
    finishStart()
    setStart(null)
    setAgain(false)
    setSwept(null)
  }
  const tourEnd = (finished: boolean) => {
    if (!finished) {
      leaveStart()
      return
    }
    setFresh(null)
    // The empty starting face has done its job.
    const old = faces.list.find((f) => f.id !== id && f.name === 'My gauge' && JSON.stringify(f.scene) === JSON.stringify(defaultScene()))
    if (old && first) faces.drop(old.id)
    finishStart()
    go(info && here ? 'sensor' : 'done')
  }
  const startAgain = () => { setAgain(true); setLookSeen(false); go('welcome') }

  const mySetup = here?.setup ?? null
  const setupState = useMemo<SetupState>(() => {
    if (!info || setupText === null || !mySetup) return { same: true, demo: false, theirs: null }
    try {
      const theirs = unpackSetup(setupText)
      return { same: sameSetup(theirs, mySetup), demo: info.demo ?? JSON.parse(setupText).demo === true, theirs }
    } catch {
      return { same: false, demo: false, theirs: null }
    }
  }, [info, setupText, mySetup])
  const noSetup = !mySetup || (!mySetup.sensors.length && mySetup.car === 'off')
  const tip = !info || !here || touring ? null : !setupState.same ? <div className="tip">
    <p>The sensors set up here for "{here.name}" are not on it yet.</p>
    <div className="buttons">
      <button className="btn main" disabled={busy} onClick={() => gauge.sendSetup()}>Save them</button>
      {setupState.theirs && <button className="btn" disabled={busy} onClick={() => gauge.setSetup(here.id, () => setupState.theirs!)}>Use the gauge's</button>}
    </div>
  </div>
    : setupState.demo && !inside && tab === 'faces' ? <Tip text={`"${here.name}" is in demo mode, so its readings are made up.${noSetup ? ' Set up its sensors to see real ones.' : ''}`} action={noSetup ? 'Set up' : 'Turn off'} disabled={busy}
      onClick={() => (noSetup ? openSensors(here.id) : gauge.act('', async (l) => { await l.demo(false); return null }))} /> : null

  const there = onGauge(current, info, gauge.sent)
  const upload = there.state === 'none' ? 'none' : there.state === 'old' ? 'old' : there.showing ? 'showing' : 'ready'
  const sending = gauge.moving === id && busy
  const mine = inside && inside.kind !== 'edit' ? gauge.owned.find((g) => g.id === inside.id) : undefined
  const view: TourView = { scene, source: use, swept: swept ? swept[1] - swept[0] : 0, connected: !!info, showing: upload === 'showing', uploading: sending || (start === 'sensors' && busy),
    setupSaved: !!info && !noSetup && setupState.same, obd: mySetup?.car === 'obd' }
  const sweep = (v: number) => setSwept((s) => (s ? [Math.min(s[0], v), Math.max(s[1], v)] : [v, v]))
  const thisFace = <ThisFace key={id} face={current} image={image} onRename={rename} onKept={faces.keptInFile} attempt={attempt} onDelete={deleteFace}
            onCopy={() => attempt(() => { const d = faces.add([current]); setFresh(null); pickPart(null, 0); window.scrollTo(0, 0); return `Made a copy. You are now changing "${d.name}".` })} />
  /** The setup's own screens cover everything else. */
  const cover = start && !touring

  if (cover) return <Start step={start} go={go} gauge={gauge} again={again} onLeave={() => { leaveStart(); if (inside) home() }}
    onUse={(s) => { setUse(s); setTab('faces'); setLookSeen(false); go('look') }}
    done={{ source: use, sent: !!info && upload === 'showing', sensors: view.setupSaved, onSensors: () => {
      if (!here) return go('done')
      if (needsSensor(use)) gauge.setSetup(here.id, (all) => addSensor(all, use))
      setTab('gauge')
      setSwept(null)
      openSensors(here.id)
      setStart('sensors')
    } }} />

  return (
    <div className={`app ${editing ? 'edit-page' : 'list-page'}${touring ? ' touring' : ''}`}>
      <header data-tour="header">
        {inside ? <>
          <div className="buttons title">
            <button className="round" aria-label="Back" onClick={back}><Icon name="back" /></button>
            <h1>{editing ? name : inside.kind === 'sensors' ? 'Sensors' : mine?.name ?? 'Gauge'}</h1>
          </div>
          {editing && <div className="buttons">
            <button className="round" aria-label="Undo" title="Undo" onClick={undo} disabled={!canUndo}><Icon name="undo" /></button>
            <button className="round" aria-label="Redo" title="Redo" onClick={redo} disabled={!canRedo}><Icon name="redo" /></button>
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
          <button className={info ? 'btn link on' : 'btn link'} aria-label={info ? `Connected to ${here?.name}` : undefined} onClick={() => (info ? setTab('gauge') : setConnecting({}))}>
            <i aria-hidden="true" /><span>{info ? here?.name ?? 'Connected' : gauge.locked ? 'Enter code' : 'Connect'}</span>
          </button>
        </>}
      </header>
      {!saved && <p className="banner" role="alert">"{name}" could not be saved in the browser. It will be lost when you close the page. Save it to a file.</p>}

      {editing ? <main>
        <Stage scene={scene} image={image} theme={theme} onTheme={setTheme} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} edit={edit} onSim={start === 'edit' ? sweep : undefined} />
        {scene.kind === 'animated' ? <AnimatedSettings scene={scene} theme={theme} edit={edit} warnings={warnings}>{thisFace}</AnimatedSettings>
          : <Settings scene={scene} image={image} theme={theme} edit={edit} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} warnings={warnings} customs={customs} onCustom={customInFace}>{thisFace}</Settings>}
        <UploadBar connected={!!info} name={here?.name} state={upload} busy={busy} sending={sending} progress={gauge.progress} onUpload={() => show(current)} />
        {start === 'edit' && <Tour canLeave={again} resetSweep={() => setSwept(null)} onEnd={tourEnd}
          steps={EDIT_STEPS} view={view} />}
      </main>
        : inside?.kind === 'sensors' && mine ? <>
          <Sensors key={mine.id} name={mine.name} setup={mine.setup ?? emptySetup()} setSetup={(make: (s: CarSetup) => CarSetup) => gauge.setSetup(mine.id, make)} saved={gauge.listSaved}
            focus={start === 'sensors' ? use : undefined} onTry={start === 'sensors' ? sweep : undefined}
            onFind={(what) => setFinding({ what })} customs={customs} onCustom={(c, made) => setMaking({ start: c, made: made ?? (() => {}), askFrom: true })}
            tooOld={info && here?.id === mine.id ? tooOldFor(info, setupReadings(mine.setup ?? emptySetup())) : null} />
          <SaveBar here={here?.id === mine.id} name={mine.name} saved={setupState.same} busy={busy} sending={busy && here?.id === mine.id} blocked={setupTooBig(mine.setup ?? emptySetup())} onSave={() => saveSensors(mine)} />
          {start === 'sensors' && <Tour steps={needsSensor(use) ? SENSOR_STEPS : OBD_STEPS} view={view} canLeave={again} resetSweep={() => setSwept(null)}
            onEnd={(finished) => (finished ? go('done') : leaveStart())} />}
        </>
        : inside?.kind === 'gauge' && mine ? <GaugePage gauge={gauge} mine={mine} setupState={setupState} onSensors={() => openSensors(mine.id)}
          onForget={() => { if (here?.id === mine.id) gauge.disconnect(); gauge.forget(mine.id); back() }}>{tip}</GaugePage>
        : tab === 'faces' ? <FacesPage faces={faces} gauge={gauge} attempt={attempt} onOpen={openFace} onShow={show} onOwn={ownAnimation} only={start === 'look' ? FIRST : undefined} source={use}
          onNew={() => attempt(() => { addFace({ name: 'New face', scene: { ...defaultScene(), kind: 'custom', custom: emptyFace() } }); return null })}
          onPick={(c, f) => {
            if (start === 'look') { setStart('edit'); pickFace(c, f, [{ source: use }], 'My first face') }
            else if (f.places.length) setPicking({ c, f })
            else pickFace(c, f, ownShows(f))
          }}>{tip}</FacesPage>
        : <GaugesPage gauge={gauge} faces={faces.list} onAdd={() => setConnecting({})} onConnect={(target) => setConnecting({ target })}
          onSettings={(g) => goInside({ kind: 'gauge', id: g.id })} onGuide={startAgain} onTerms={() => setReading(true)}>{tip}</GaugesPage>}

      {start === 'look' && <LookCoach seen={lookSeen} />}
      {start === 'look' && !lookSeen && <Sheet title="Let's pick the look" onClose={() => setLookSeen(true)}>
        <p>These are ready-made faces. Start with the first one. You can change everything about it next.</p>
        <button className="big" onClick={() => setLookSeen(true)}>Show me</button>
      </Sheet>}

      {note && !connecting && !((sending || touring) && !note.bad) && <div className={inside?.kind === 'edit' || inside?.kind === 'sensors' ? 'toast over-upload' : inside ? 'toast low' : 'toast'}>
        <p className={note.bad ? 'bad' : undefined} role={note.bad ? 'alert' : 'status'}>{note.text}</p>
        {!busy && <button aria-label="Close message" onClick={() => setNote(null)}><Icon name="close" /></button>}
        {gauge.progress !== null && <progress value={gauge.progress} aria-label="Sent" />}
      </div>}
      {picking && <PickReadings {...picking} picks={chosen} onPicks={setChosen} customs={customs} onClose={() => setPicking(null)}
        onCustom={(made) => setMaking({ askFrom: false, made })} onUse={(shows) => { setPicking(null); pickFace(picking.c, picking.f, shows) }} />}
      {finding && mine && <Finder key={mine.id} gauge={gauge} mine={mine} customs={customs} first={finding.what} setSetup={(make) => gauge.setSetup(mine.id, make)}
        onNewCustom={(c) => setCustoms((all) => mergeCustom(all, [c]))} onMakeCustom={(made) => setMaking({ askFrom: false, made })}
        onConnect={() => setConnecting({ target: mine })} onClose={() => setFinding(null)} />}
      {making && <CustomForm start={making.start} askFrom={making.askFrom && !making.start} onSave={saveCustom} onClose={() => setMaking(null)}
        usedBy={faces.list.filter((f) => customIn(f.scene).some((c) => c.id === making.start?.id)).map((f) => f.name)}
        onDelete={making.start && (() => deleteCustom(making.start!))} />}
      {connecting && <ConnectSheet gauge={gauge} target={connecting.target} onClose={(connected) => {
        setConnecting(null)
        if (!connected) waiting.current = saving.current = null
      }} />}
      {gauge.met && info && here && !connecting && !busy && !start && <Sheet title="Name your new gauge" onClose={gauge.greeted}>
        <NameForm start="" canKeep={info.name !== undefined} busy={busy} button="Save name" onSave={async (n) => { await gauge.rename(here.id, n); gauge.greeted() }} />
      </Sheet>}
      {reading && <Sheet title="Safety and disclaimer" onClose={() => setReading(false)}>
        <TermsText />
        <p className="hint">{termsAccepted() ? 'You accepted this on this device.' : 'You are asked to accept this before the first connection.'}</p>
      </Sheet>}
    </div>
  )
}

/** Dims the gallery except for the face to start with. */
function LookCoach({ seen }: { seen: boolean }) {
  useSpotlight(FIRST, FIRST)
  const [collection, face] = FIRST.split('/')
  const c = GALLERY.find((x) => x.id === collection)!
  return seen ? <div className="coach" role="dialog" aria-label="Pick a face" aria-live="polite">
    <div className="coach-top"><strong>Tap the {c.faces.find((f) => f.id === face)!.name.toLowerCase()} {c.name.toLowerCase()}</strong></div>
    <p>The others are waiting for you afterward.</p>
  </div> : null
}

function Tip({ text, action, disabled, onClick }: { text: string; action: string; disabled?: boolean; onClick: () => void }) {
  return <div className="tip"><p>{text}</p><button className="btn main" disabled={disabled} onClick={onClick}>{action}</button></div>
}
