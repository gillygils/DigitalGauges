import { useCallback, useEffect, useState } from 'react'
import { checkScene } from '../gauge/checks.ts'
import { activeReadings, type Theme } from '../gauge/scene.ts'
import { Designs } from './Designs.tsx'
import { Sensors } from './Sensors.tsx'
import { Settings } from './Settings.tsx'
import { Stage } from './Stage.tsx'
import { useImage } from './images.ts'
import { useSetup } from './useSetup.ts'
import { GaugePage } from './GaugePage.tsx'
import { useGauge } from './useGauge.ts'
import { useScene } from './useScene.ts'

export function App() {
  const { id, name, load, rename, scene, edit, saved, undo, redo, canUndo, canRedo } = useScene()
  const [page, setPage] = useState<'design' | 'sensors' | 'gauge'>('design')
  const car = useSetup()
  const gauge = useGauge()
  const [listing, setListing] = useState(false)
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

  useEffect(() => {
    const t = setTimeout(() => setWarnings(checkScene(scene, image)), 150)
    return () => clearTimeout(t)
  }, [scene, image])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (listing || page !== 'design') return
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
  }, [undo, redo, listing, page])

  const go = (to: typeof page) => {
    setPage(to)
    window.scrollTo(0, 0)
  }

  return (
    <div className={`app ${page === 'design' ? 'design-page' : 'sensors-page'}`}>
      <header>
        <h1>Gauge Studio<small>{page === 'sensors' ? 'Your car' : name}</small></h1>
        <nav className="segmented" aria-label="Pages">
          <button aria-current={page === 'design' ? 'page' : undefined} onClick={() => go('design')}>Design</button>
          <button aria-current={page === 'sensors' ? 'page' : undefined} onClick={() => go('sensors')}>Sensors</button>
          <button aria-current={page === 'gauge' ? 'page' : undefined} onClick={() => go('gauge')}>Gauge</button>
        </nav>
        {page === 'design' && <div className="buttons">
          <button className="round" aria-label="Undo" title="Undo" onClick={undo} disabled={!canUndo}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-2" transform="translate(0 -1.5)" /></svg>
          </button>
          <button className="round" aria-label="Redo" title="Redo" onClick={redo} disabled={!canRedo}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 5 5-5 5M20 10H10a6 6 0 0 0 0 12h2" transform="translate(0 -1.5)" /></svg>
          </button>
          <button className="btn" onClick={() => setListing(true)}>Designs</button>
        </div>}
      </header>
      {!saved && <p className="banner" role="alert">This design could not be saved in the browser. It will be lost when you close the page. Open Designs and save it to a file.</p>}
      {page === 'sensors' ? <Sensors {...car} />
        : page === 'gauge' ? <GaugePage gauge={gauge} name={name} scene={scene} image={image} setup={car.setup} setSetup={car.setSetup} /> : <main>
        <Stage scene={scene} image={image} theme={theme} onTheme={setTheme} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} edit={edit} />
        <Settings scene={scene} image={image} theme={theme} edit={edit} selected={selected} onSelect={setPicked}
          part={part} onPart={pickPart} warnings={warnings} />
      </main>}
      {listing && <Designs current={{ id, name, scene }} saved={saved} onRename={rename} onClose={() => setListing(false)}
        onLoad={(d) => { pickPart(null, 0); load(d) }} />}
    </div>
  )
}
