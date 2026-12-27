import { memo, useEffect, useRef, useState } from 'react'
import { SIZE } from '../gauge/layout.ts'
import { FONTS } from '../gauge/fonts.ts'
import { GaugePainter } from '../gauge/render.ts'
import {
  BARS, PRESETS, activeReadings, defaultReading, editReading, limitError, rangeError, withUnit,
  type Palette, type Reading, type Scene, type SceneKind, type Style, type Theme,
} from '../gauge/scene.ts'
import { SOURCES, getSource, getUnit, roundTo, type SourceId } from '../gauge/sources.ts'
import { Choice, ColorField, FileButton, NumberField, Range, Section, SelectField, Switch } from './fields.tsx'
import { importImage } from './images.ts'
import type { Edit } from './useScene.ts'

const STYLES: { value: Style; label: string }[] = [
  { value: 'analog', label: 'Analog' }, { value: 'digital', label: 'Digital' }, { value: 'combo', label: 'Combo' },
]

const KINDS: { value: SceneKind; label: string }[] = [{ value: 'single', label: 'One gauge' }, { value: 'quad', label: 'Four readings' }]
const PLACES = ['Top left', 'Top right', 'Bottom left', 'Bottom right']

function Thumb({ scene, theme, image }: { scene: Scene; theme: Theme; image: HTMLImageElement | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Small pictures can wait, so dragging a color stays smooth on the main gauge.
  useEffect(() => {
    const later = setTimeout(() => {
    const frames = activeReadings(scene).map((r) => {
      const v = r.min + (r.max - r.min) * 0.6
      return { shown: v, value: v, alerts: { high: false, low: false } }
    })
    new GaugePainter(scene, theme, image).paint(ref.current!.getContext('2d', { willReadFrequently: true })!, frames)
    }, 60)
    return () => clearTimeout(later)
  }, [scene, theme, image])
  return <canvas ref={ref} width={SIZE} height={SIZE} aria-hidden="true" />
}

interface Props {
  scene: Scene
  image: HTMLImageElement | null
  theme: Theme
  edit: Edit
  selected: number
  warnings: string[]
}

export const Settings = memo(function Settings({ scene, image, theme, edit, selected, warnings }: Props) {
  const [imageError, setImageError] = useState<string | null>(null)
  const [allFour, setAllFour] = useState(true)
  const quad = scene.kind === 'quad'
  const style = quad ? scene.quadStyles[selected] : scene.style
  const digital = style === 'digital'
  const withStyle = (s: Scene, v: Style): Scene =>
    s.kind === 'quad' ? { ...s, quadStyles: s.quadStyles.map((old, i) => (allFour || i === selected ? v : old)) } : { ...s, style: v }
  const uses = (v: Style) => (quad && allFour ? scene.quadStyles.every((s) => s === v) : style === v)
  // Bar and lettering follow the same "All four" choice as the style.
  const withLook = (s: Scene, patch: Partial<Reading>): Scene =>
    s.kind === 'quad' ? { ...s, quad: s.quad.map((r, i) => (allFour || i === selected ? { ...r, ...patch } : r)) }
      : { ...s, single: { ...s.single, ...patch } }
  const has = (test: (r: Reading) => boolean) => (quad && allFour ? scene.quad.every(test) : test(reading))
  const showBars = quad && allFour ? scene.quadStyles.includes('digital') : digital
  const reading = activeReadings(scene)[selected] ?? scene.single
  const source = getSource(reading.source)
  const unit = getUnit(source, reading.unit)
  const set = (patch: Partial<Scene>, tag?: string) => edit((s) => ({ ...s, ...patch }), tag)
  const change = (make: (r: Reading) => Reading, tag?: string) => edit((s) => editReading(s, selected, make), tag)
  const setReading = (patch: Partial<Reading>, tag?: string) => change((r) => ({ ...r, ...patch }), tag)
  const fine = Math.pow(10, -reading.decimals) * (reading.decimals === 0 && reading.max - reading.min >= 1000 ? 100 : 1)

  const setRange = (patch: Partial<Reading>) => {
    const next = { ...reading, ...patch }
    // A digital quarter has no dial marks, so their spacing must not block a range.
    if (quad && digital && next.max > next.min && rangeError(next)) next.step = (next.max - next.min) / 5
    const error = rangeError(next) ??
      (limitError(next) ? 'A warning limit would fall outside this range. Change the limit first.' : null)
    if (!error) setReading(next)
    return error
  }
  const setLimit = (patch: Partial<Reading>) => {
    const error = limitError({ ...reading, ...patch })
    if (!error) setReading(patch)
    return error
  }
  const toggleLimit = (key: 'warnHigh' | 'warnLow', on: boolean) => {
    if (!on) return setReading({ [key]: null })
    const other = key === 'warnHigh' ? reading.warnLow : reading.warnHigh
    const span = reading.max - reading.min
    let v = roundTo(reading.min + span * (key === 'warnHigh' ? 0.85 : 0.15), reading.decimals)
    // Stay on the correct side of the other limit.
    if (other !== null && (key === 'warnHigh' ? v <= other : v >= other))
      v = roundTo((other + (key === 'warnHigh' ? reading.max : reading.min)) / 2, reading.decimals)
    setLimit({ [key]: v })
  }
  const setColor = (key: keyof Palette, color: string) =>
    edit((s) => ({ ...s, colors: { ...s.colors, [theme]: { ...s.colors[theme], [key]: color } } }), `color-${theme}-${key}`)

  const addImage = async (file: File) => {
    setImageError(null)
    try {
      set({ image: await importImage(file) })
    } catch {
      setImageError('That picture could not be opened. Try a JPG or PNG.')
    }
  }

  return (
    <div className="settings">
      <Section title="Scene">
        <div className="styles two">
          {KINDS.map((o) => (
            <button key={o.value} aria-pressed={scene.kind === o.value} onClick={() => scene.kind !== o.value && set({ kind: o.value })}>
              <Thumb scene={{ ...scene, kind: o.value }} theme={theme} image={image} />
              {o.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Style">
        {quad && <Choice label="Change" value={allFour ? 'all' : 'one'} onChange={(v) => setAllFour(v === 'all')}
          options={[{ value: 'all', label: 'All four' }, { value: 'one', label: `Only ${PLACES[selected].toLowerCase()}` }]} />}
        <div className="styles">
          {STYLES.map((o) => (
            <button key={o.value} aria-pressed={uses(o.value)} onClick={() => !uses(o.value) && edit((s) => withStyle(s, o.value))}>
              <Thumb scene={withStyle(scene, o.value)} theme={theme} image={image} />
              {o.label}
            </button>
          ))}
        </div>
        {quad && scene.quadStyles.some((s) => s !== 'digital') &&
          <p className="hint">Each small dial is only about 21 mm across. Digital gives the largest numbers.</p>}
        {showBars && <>
          <h3>Bar</h3>
          <div className="styles">
            {BARS.map((o) => (
              <button key={o.id} aria-pressed={has((r) => r.bar === o.id)} onClick={() => !has((r) => r.bar === o.id) && edit((s) => withLook(s, { bar: o.id }))}>
                <Thumb scene={withLook(scene, { bar: o.id })} theme={theme} image={image} />
                {o.name}
              </button>
            ))}
          </div>
        </>}
        <h3>Lettering</h3>
        <div className="fonts">
          {FONTS.map((o) => (
            <button key={o.id} aria-pressed={has((r) => r.font === o.id)} onClick={() => !has((r) => r.font === o.id) && edit((s) => withLook(s, { font: o.id }))}>
              <span style={{ fontFamily: `"${o.id}"`, fontWeight: o.weight, fontSize: Math.round(20 / o.height) }} aria-hidden="true">128</span>
              {o.name}
            </button>
          ))}
        </div>
      </Section>

      <Section title={quad ? `${PLACES[selected]} reading` : 'Reading'}>
        <div>
          <SelectField label="Show" value={reading.source} options={SOURCES.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => change((r) => ({ ...defaultReading(v as SourceId), font: r.font, bar: r.bar }))} />
          <SelectField label="Unit" value={unit.id}
            options={source.units.map((u) => ({ value: u.id, label: u.divideLabels ? 'rpm' : u.id === 'afr' ? 'AFR (gasoline)' : u.id === 'lambda' ? 'Lambda' : u.label }))}
            onChange={(v) => change((r) => withUnit(r, v))} />
        </div>
        <div className="field">
          <label htmlFor="name">Name on the gauge</label>
          <input id="name" value={reading.label} maxLength={12} autoComplete="off" onChange={(e) => setReading({ label: e.target.value }, `label-${selected}`)} />
        </div>
      </Section>

      <Section title="Range" key={`range-${scene.kind}-${selected}`}>
        <div>
          <NumberField label="Lowest" value={reading.min} step={reading.step} onCommit={(v) => setRange({ min: v })} />
          <NumberField label="Highest" value={reading.max} step={reading.step} onCommit={(v) => setRange({ max: v })} />
          {!(quad && digital) && <NumberField label={quad ? 'Mark every' : 'Label every'} value={reading.step} step={unit.step / 5} onCommit={(v) => setRange({ step: v })} />}
          <Choice label="Decimals" value={String(reading.decimals)} options={['0', '1', '2'].map((v) => ({ value: v, label: v }))}
            onChange={(v) => setReading({ decimals: Number(v) })} />
        </div>
      </Section>

      <Section title="Warnings" key={`warn-${scene.kind}-${selected}`}>
        <div>
          {(['warnLow', 'warnHigh'] as const).map((key) => {
            const name = key === 'warnLow' ? 'low' : 'high'
            const v = reading[key]
            return (
              <div key={key}>
                <Switch label={`Warn when ${name}`} checked={v !== null} onChange={(on) => toggleLimit(key, on)} />
                {v !== null && <NumberField label={name === 'low' ? 'At or below' : 'At or above'} value={v} step={fine}
                  onCommit={(n) => setLimit({ [key]: n })} />}
              </div>
            )
          })}
        </div>
        <p className="hint">The starting limits are examples. Set them for your engine.</p>
      </Section>

      <Section title="Look">
        <div className="presets" role="group" aria-label="Color sets">
          {PRESETS.map((p) => {
            const c = p.colors[theme]
            return (
              <button key={p.id} aria-pressed={JSON.stringify(p.colors) === JSON.stringify(scene.colors)}
                onClick={() => set({ colors: structuredClone(p.colors) })}>
                <span className="swatch" style={{ background: c.face, borderColor: c.marks }}><i style={{ background: c.live }} /></span>
                {p.name}
              </button>
            )
          })}
        </div>
        <h3>{theme === 'day' ? 'Day colors' : 'Night colors'}</h3>
        <div className="colors">
          <ColorField label="Face" value={scene.colors[theme].face} onChange={(v) => setColor('face', v)} />
          <ColorField label="Markings" value={scene.colors[theme].marks} onChange={(v) => setColor('marks', v)} />
          <ColorField label={quad ? (scene.quadStyles.every((s) => s === 'digital') ? 'Bars' : scene.quadStyles.includes('digital') ? 'Needles, bars' : 'Needles') : digital ? 'Bar' : 'Needle'} value={scene.colors[theme].live} onChange={(v) => setColor('live', v)} />
          {(quad ? scene.quadStyles.some((s) => s !== 'analog') : style !== 'analog') && <ColorField label={quad ? 'Numbers' : 'Number'} value={scene.colors[theme].number} onChange={(v) => setColor('number', v)} />}
          <ColorField label="Warning" value={scene.colors[theme].warn} onChange={(v) => setColor('warn', v)} />
        </div>
      </Section>

      <Section title="Face picture">
        <div className="buttons">
          <FileButton onFile={addImage}>{scene.image ? 'Change picture' : 'Add a picture'}</FileButton>
          {scene.image && <button className="btn" onClick={() => set({ image: null })}>Remove</button>}
        </div>
        {imageError && <p className="error" role="alert">{imageError}</p>}
        {scene.image && (
          <div className="slider">
            <label htmlFor="dim">Fade picture into the face color <span>{scene.imageDim}%</span></label>
            <Range id="dim" min={0} max={90} step={5} value={scene.imageDim}
              onChange={(e) => set({ imageDim: e.target.valueAsNumber }, 'dim')} />
          </div>
        )}
        <p className="hint">The picture is cropped to a centered square and stays on this device.</p>
      </Section>

      <Section title="Readability">
        {warnings.length ? <ul className="warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          : <p className="hint">No problems found in the day or night colors. Sunlight still needs checking on the real screen.</p>}
      </Section>
    </div>
  )
})
