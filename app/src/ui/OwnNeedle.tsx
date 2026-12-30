import { useMemo, useState } from 'react'
import { MAX_SIDE, PIVOT_X, PIVOT_Y, SIZE_RANGE, clearBackground, hasClear, makePicture, trim, type NeedlePicture, type Pixels } from '../gauge/ownneedle.ts'
import type { Scene, Theme } from '../gauge/scene.ts'
import { FileButton, Range, Switch } from './fields.tsx'
import { Sheet } from './Sheet.tsx'
import { Thumb } from './Thumb.tsx'
import type { Edit } from './useScene.ts'

function paper(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  return [canvas, ctx]
}
const read = (ctx: CanvasRenderingContext2D, w: number, h: number): Pixels => ({ data: ctx.getImageData(0, 0, w, h).data, w, h })

async function load(file: File): Promise<Pixels> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    // Some drawings (SVG) have no size of their own.
    const [iw, ih] = [img.naturalWidth || 400, img.naturalHeight || 400]
    const k = Math.min(1, 400 / Math.max(iw, ih))
    const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k))
    const [, ctx] = paper(w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return read(ctx, w, h)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The finished needle, or null if nothing is left of the picture. */
function prepare(from: Pixels, clear: boolean, turn: number): NeedlePicture | null {
  const px = clear ? clearBackground(from) : from
  const [source, s] = paper(px.w, px.h)
  s.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.w, px.h), 0, 0)
  const side = Math.ceil(Math.hypot(px.w, px.h))
  const [turned, t] = paper(side, side)
  t.translate(side / 2, side / 2)
  t.rotate((turn * Math.PI) / 180)
  t.drawImage(source, -px.w / 2, -px.h / 2)
  const cut = trim(read(t, side, side))
  if (!cut) return null
  const k = Math.min(1, MAX_SIDE / Math.max(cut.w, cut.h))
  if (k === 1) return makePicture(cut)
  t.setTransform(1, 0, 0, 1, 0, 0)
  t.clearRect(0, 0, side, side)
  t.putImageData(new ImageData(new Uint8ClampedArray(cut.data), cut.w, cut.h), 0, 0)
  const w = Math.max(1, Math.round(cut.w * k)), h = Math.max(1, Math.round(cut.h * k))
  const [, small] = paper(w, h)
  small.drawImage(turned, 0, 0, cut.w, cut.h, 0, 0, w, h)
  return makePicture(read(small, w, h))
}

function Slider({ id, label, value, limits: [min, max], onChange }: { id: string; label: string; value: number; limits: readonly [number, number]; onChange: (v: number) => void }) {
  return <div className="slider"><label htmlFor={id}>{label}</label><Range id={id} min={min} max={max} step={1} value={value} onChange={(e) => onChange(e.target.valueAsNumber)} /></div>
}

/** Adds the user's own picture as a needle, and sets how it turns. `use` puts it on the needle being edited. */
export function OwnNeedle({ scene, theme, edit, active, use }: { scene: Scene; theme: Theme; edit: Edit; active: boolean; use: (s: Scene) => Scene }) {
  const [from, setFrom] = useState<Pixels | null>(null)
  const [clear, setClear] = useState(false)
  const [turn, setTurn] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const next = useMemo(() => (from ? prepare(from, clear, turn) : null), [from, clear, turn])
  const preview = useMemo(() => (next ? use({ ...scene, needlePicture: next }) : null), [next]) // The rest cannot change while the panel is open.
  const mine = scene.needlePicture
  const set = (patch: Partial<NeedlePicture>, tag: string) => edit((s) => (s.needlePicture ? { ...s, needlePicture: { ...s.needlePicture, ...patch } } : s), tag)
  const open = async (file: File) => {
    setError(null)
    try {
      const px = await load(file)
      setTurn(0)
      setClear(!hasClear(px))
      setFrom(px)
    } catch {
      setError('That picture could not be opened. Try a PNG or JPG.')
    }
  }
  const percent = ([a, b]: readonly [number, number]) => [a * 100, b * 100] as const
  return (
    <div className="block">
      <div className="buttons"><FileButton onFile={open}>{mine ? 'Change my picture' : 'Use my own picture'}</FileButton></div>
      {error && <p className="error" role="alert">{error}</p>}
      {active && mine && <>
        <Slider id="needle-size" label="Size" value={mine.size} limits={SIZE_RANGE} onChange={(size) => set({ size }, 'needle-size')} />
        <Slider id="needle-y" label="Turning point, from the tip down" value={Math.round(mine.y * 100)} limits={percent(PIVOT_Y)} onChange={(v) => set({ y: v / 100 }, 'needle-y')} />
        <Slider id="needle-x" label="Turning point, left to right" value={Math.round(mine.x * 100)} limits={percent(PIVOT_X)} onChange={(v) => set({ x: v / 100 }, 'needle-x')} />
        <p className="hint">Your picture keeps its own colors, also in a warning. The words HIGH and LOW still show.</p>
      </>}
      {from && <Sheet title="Your needle" onClose={() => setFrom(null)}>
        <div className="custom-look">{preview && <Thumb scene={preview} theme={theme} image={null} />}</div>
        {!next && <p className="error" role="alert">Nothing is left of the picture. Keep its background.</p>}
        <div><Switch label="Remove the background" checked={clear} onChange={setClear} /></div>
        <Slider id="needle-turn" label="Turn it until the tip points the way a needle would" value={turn} limits={[-180, 180]} onChange={setTurn} />
        <div className="buttons">
          <button className="btn" onClick={() => setTurn((t) => (t <= -90 ? t + 270 : t - 90))}>Quarter turn left</button>
          <button className="btn" onClick={() => setTurn((t) => (t >= 90 ? t - 270 : t + 90))}>Quarter turn right</button>
        </div>
        <button className="big" disabled={!next} onClick={() => { edit((s) => use({ ...s, needlePicture: next })); setFrom(null) }}>Use this needle</button>
        <p className="hint">A long, narrow picture works best. It stays on your devices and your gauge. Use only pictures you are allowed to use.</p>
      </Sheet>}
    </div>
  )
}
