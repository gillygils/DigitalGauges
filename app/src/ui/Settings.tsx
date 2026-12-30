import { memo, useState, type ReactNode } from 'react'
import { FONTS } from '../gauge/fonts.ts'
import {
  BARS, PRESETS, WARN_STYLES, activeReadings, defaultReading, editReading, limitError, rangeError, withUnit,
  type Palette, type Reading, type Scene, type SceneKind, type Style, type Theme, type WarnStyle,
} from '../gauge/scene.ts'
import type { CustomReading } from '../gauge/custom.ts'
import { SOURCES, isCustom, sourceOf, getUnit, nameInText, roundTo, type SourceId } from '../gauge/sources.ts'
import type { Item } from '../gauge/items.ts'
import { MAX_READINGS } from '../gauge/items.ts'
import { addReading, emptyFace, removeReading, unlock } from '../gauge/edit.ts'
import { Choice, ColorField, FileButton, NumberField, Range, Section, SelectField, Switch } from './fields.tsx'
import type { PickPart } from './PartEditor.tsx'
import { OutlineSettings } from './OutlineSettings.tsx'
import { NEEDLES } from '../gauge/needles.ts'
import { OwnAnimations } from './OwnAnimations.tsx'
import { OwnNeedle } from './OwnNeedle.tsx'
import { PartPanel } from './PartPanel.tsx'
import { Thumb } from './Thumb.tsx'
import { NumberColor } from './NumberColor.tsx'
import { Ranges } from './Ranges.tsx'
import { buildLayout } from '../gauge/layout.ts'
import { importImage } from './images.ts'
import type { Edit } from './useScene.ts'

const STYLES: { value: Style; label: string }[] = [
  { value: 'analog', label: 'Analog' }, { value: 'digital', label: 'Digital' }, { value: 'combo', label: 'Combo' },
]

const KINDS: { value: SceneKind; label: string }[] = [{ value: 'single', label: 'One gauge' }, { value: 'quad', label: 'Four readings' }, { value: 'custom', label: 'Build your own' }]
const PLACES = ['Top left', 'Top right', 'Bottom left', 'Bottom right']

interface Props {
  scene: Scene
  image: HTMLImageElement | null
  theme: Theme
  edit: Edit
  selected: number
  onSelect: (i: number) => void
  part: Item | null
  onPart: PickPart
  warnings: string[]
  /** The readings the user made up. */
  customs: CustomReading[]
  /** Makes a reading, or changes the given one. */
  onCustom: (c?: CustomReading) => void
  children?: ReactNode
}

export const Settings = memo(function Settings({ scene, image, theme, edit, selected, onSelect, part, onPart, warnings, customs, onCustom, children }: Props) {
  const [imageError, setImageError] = useState<string | null>(null)
  const [allFour, setAllFour] = useState(true)
  const quad = scene.kind === 'quad'
  const custom = scene.kind === 'custom' ? scene.custom : null
  const style = quad ? scene.quadStyles[selected] : scene.style
  const digital = style === 'digital'
  const withStyle = (s: Scene, v: Style): Scene =>
    s.kind === 'quad' ? { ...s, quadStyles: s.quadStyles.map((old, i) => (allFour || i === selected ? v : old)) } : { ...s, style: v }
  // The first visit starts from the design on screen.
  const withKind = (s: Scene, kind: SceneKind): Scene =>
    kind === 'custom' ? { ...s, kind, custom: s.custom ?? unlock(s) } : { ...s, kind }
  const restart = (from: 'single' | 'quad' | 'empty') => {
    onPart(null)
    onSelect(0)
    edit((s) => ({ ...s, custom: from === 'empty' ? emptyFace() : unlock({ ...s, kind: from }) }))
  }
  const uses = (v: Style) => (quad && allFour ? scene.quadStyles.every((s) => s === v) : style === v)
  // Bar and lettering follow the same "All four" choice as the style.
  const withLook = (s: Scene, patch: Partial<Reading>): Scene =>
    s.kind === 'quad' ? { ...s, quad: s.quad.map((r, i) => (allFour || i === selected ? { ...r, ...patch } : r)) }
      : { ...s, single: { ...s.single, ...patch } }
  const has = (test: (r: Reading) => boolean) => (quad && allFour ? scene.quad.every(test) : test(reading))
  const showBars = quad && allFour ? scene.quadStyles.includes('digital') : digital
  const showNeedles = quad && allFour ? scene.quadStyles.some((s) => s !== 'digital') : !digital
  const reading = activeReadings(scene)[selected] ?? scene.single
  const mine = buildLayout(scene).live.filter((p) => p.reading === selected)
  const shows = { bar: mine.some((p) => p.type === 'arc'), needle: mine.some((p) => p.type === 'needle' || (p.type === 'pointer' && p.length)), number: mine.some((p) => p.type === 'number') }
  const rangesOnBar = !!reading.bands?.list.length && reading.bands.bar !== 'off'
  const source = sourceOf(reading)
  const unit = getUnit(source, reading.unit)
  // An undone change can bring back one that is no longer in the list.
  const choices = reading.custom && !customs.some((c) => c.id === reading.source) ? [...customs, reading.custom] : customs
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
      <Section title="Scene" tour="scene">
        <div className="styles">
          {KINDS.map((o) => (
            <button key={o.value} aria-pressed={scene.kind === o.value} onClick={() => scene.kind !== o.value && edit((s) => withKind(s, o.value))}>
              <Thumb scene={withKind(scene, o.value)} theme={theme} image={image} />
              {o.label}
            </button>
          ))}
        </div>
      </Section>

      {custom && <PartPanel face={custom} part={part} onPart={onPart} edit={edit} selected={selected} theme={theme} scene={scene} />}
      {custom && <Section title="Start again from">
        <div className="buttons">
          <button className="btn" onClick={() => restart('single')}>One gauge</button>
          <button className="btn" onClick={() => restart('quad')}>Four readings</button>
          <button className="btn" onClick={() => restart('empty')}>Empty screen</button>
        </div>
        <p className="hint">This replaces all your parts. Undo brings them back.</p>
      </Section>}

      {!custom && <Section title="Style">
        {quad && <Choice label="Change" value={allFour ? 'all' : 'one'} onChange={(v) => setAllFour(v === 'all')}
          options={[{ value: 'all', label: 'All four' }, { value: 'one', label: `Only ${PLACES[selected].toLowerCase()}` }]} />}
        <div className="styles" data-tour="style">
          {STYLES.map((o) => (
            <button data-pick={o.value} key={o.value} aria-pressed={uses(o.value)} onClick={() => !uses(o.value) && edit((s) => withStyle(s, o.value))}>
              <Thumb scene={withStyle(scene, o.value)} theme={theme} image={image} />
              {o.label}
            </button>
          ))}
        </div>
        {quad && scene.quadStyles.some((s) => s !== 'digital') &&
          <p className="hint">Each small dial is only about 21 mm across. Digital gives the largest numbers.</p>}
        {showNeedles && <div className="block">
          <h3>Needle</h3>
          <div className="styles">
            {[...NEEDLES, ...(scene.needlePicture ? [{ id: 'own' as const, name: 'My picture' }] : [])].map((o) => (
              <button data-pick={o.id} key={o.id} aria-pressed={has((r) => (r.needle ?? 'plain') === o.id)} onClick={() => edit((s) => withLook(s, { needle: o.id === 'plain' ? undefined : o.id }))}>
                <Thumb scene={withLook(scene, { needle: o.id })} theme={theme} image={image} />
                {o.name}
              </button>
            ))}
          </div>
          <OwnNeedle scene={scene} theme={theme} edit={edit} active={has((r) => r.needle === 'own')} use={(s) => withLook(s, { needle: 'own' })} />
          <p className="hint">Shapes take the needle color below. Shapes and pictures need gauge program 1.5.0 or newer.</p>
        </div>}
        {showBars && <div className="block" data-tour="bar">
          <h3>Bar</h3>
          <div className="styles">
            {BARS.map((o) => (
              <button data-pick={o.id} key={o.id} aria-pressed={has((r) => r.bar === o.id)} onClick={() => !has((r) => r.bar === o.id) && edit((s) => withLook(s, { bar: o.id }))}>
                <Thumb scene={withLook(scene, { bar: o.id })} theme={theme} image={image} />
                {o.name}
              </button>
            ))}
          </div>
          {rangesOnBar ? <p className="hint">This bar uses the color ranges below.</p> : <SelectField label="In a warning" value={reading.warnBar} options={WARN_STYLES.map((w) => ({ value: w.id, label: w.name }))}
            onChange={(v) => edit((s) => withLook(s, { warnBar: v as WarnStyle }))} />}
        </div>}
        <div className="block" data-tour="lettering">
        <h3>Lettering</h3>
        <div className="fonts">
          {FONTS.map((o) => (
            <button data-pick={o.id} key={o.id} aria-pressed={has((r) => r.font === o.id)} onClick={() => !has((r) => r.font === o.id) && edit((s) => withLook(s, { font: o.id }))}>
              <span style={{ fontFamily: `"${o.id}"`, fontWeight: o.weight, fontSize: Math.round(20 / o.height) }} aria-hidden="true">128</span>
              {o.name}
            </button>
          ))}
        </div>
        </div>
      </Section>}

      <Section tour="reading" title={quad ? `${PLACES[selected]} reading` : custom ? 'Readings' : 'Reading'}>
        {custom && <>
          <div className="buttons" role="group" aria-label="Reading to edit">
            {custom.readings.map((r, i) => (
              <button key={i} className="btn" aria-pressed={i === selected} onClick={() => onSelect(i)}>{sourceOf(r).name}</button>
            ))}
            {custom.readings.length < MAX_READINGS && <button className="btn" onClick={() => {
              onSelect(custom.readings.length)
              edit((s) => ({ ...s, custom: addReading(s.custom!) }))
            }}>Add reading</button>}
          </div>
          <p className="hint">The range and warnings below belong to the chosen reading. Up to {MAX_READINGS} fit on one face.</p>
        </>}
        <div>
          <SelectField label="Show" value={reading.source} options={[...SOURCES, ...choices.map((c) => sourceOf({ source: c.id, custom: c }))].map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => change((r) => ({ ...defaultReading(v as SourceId, choices.find((c) => c.id === v)), font: r.font, bar: r.bar, warnBar: r.warnBar, fixedNumber: r.fixedNumber }))} />
          {!isCustom(reading.source) && <SelectField label="Unit" value={unit.id}
            options={source.units.map((u) => ({ value: u.id, label: u.divideLabels ? 'rpm' : u.id === 'afr' ? 'AFR (gasoline)' : u.id === 'lambda' ? 'Lambda' : u.label }))}
            onChange={(v) => change((r) => withUnit(r, v))} />}
        </div>
        <div className="buttons">
          {reading.custom && <button className="btn" onClick={() => onCustom(customs.find((c) => c.id === reading.source) ?? reading.custom)}>Change this reading</button>}
          <button className="btn" onClick={() => onCustom()}>Make your own reading</button>
        </div>
        <div className="field">
          <label htmlFor="name">Name on the gauge</label>
          <input id="name" value={reading.label} maxLength={12} autoComplete="off" onChange={(e) => setReading({ label: e.target.value }, `label-${selected}`)} />
        </div>
        {custom && custom.readings.length > 1 && <div className="buttons">
          <button className="btn" onClick={() => {
            onSelect(0)
            edit((s) => ({ ...s, custom: removeReading(s.custom!, selected) }))
          }}>Remove {nameInText(source)} and its parts</button>
        </div>}
      </Section>

      <Section title="Range" tour="range" key={`range-${scene.kind}-${selected}`}>
        <div>
          <NumberField label="Lowest" value={reading.min} step={reading.step} onCommit={(v) => setRange({ min: v })} />
          <NumberField label="Highest" value={reading.max} step={reading.step} onCommit={(v) => setRange({ max: v })} />
          {!(quad && digital) && <NumberField label={quad ? 'Mark every' : 'Label every'} value={reading.step} step={unit.step / 5} onCommit={(v) => setRange({ step: v })} />}
          <Choice label="Decimals" value={String(reading.decimals)} options={['0', '1', '2'].map((v) => ({ value: v, label: v }))}
            onChange={(v) => setReading({ decimals: Number(v) })} />
        </div>
      </Section>

      <Section title="Warnings" tour="warnings" key={`warn-${scene.kind}-${selected}`}>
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
        {shows.number && !reading.bands?.list.length && <NumberColor reading={reading} onChange={setReading} />}
        <p className="hint">The starting limits are examples. Set them for your engine.</p>
      </Section>

      <Ranges key={`ranges-${scene.kind}-${selected}`} title={quad ? `Color ranges, ${PLACES[selected].toLowerCase()}` : 'Color ranges'} reading={reading} theme={theme} step={Math.max(fine, 0.01)} has={shows}
        onChange={(bands, tag) => setReading({ bands }, tag)} onPatch={setReading} />

      <Section title="Look">
        <div className="presets" data-tour="look" role="group" aria-label="Color sets">
          {PRESETS.map((p) => {
            const c = p.colors[theme]
            return (
              <button data-pick={p.id} key={p.id} aria-pressed={JSON.stringify(p.colors) === JSON.stringify(scene.colors)}
                onClick={() => set({ colors: structuredClone(p.colors) })}>
                <span className="swatch" style={{ background: c.face, borderColor: c.marks }}><i style={{ background: c.live }} /></span>
                {p.name}
              </button>
            )
          })}
        </div>
        <div className="block" data-tour="colors">
        <h3>{theme === 'day' ? 'Day colors' : 'Night colors'}</h3>
        <div className="colors">
          <ColorField label="Face" value={scene.colors[theme].face} onChange={(v) => setColor('face', v)} />
          <ColorField label="Markings" value={scene.colors[theme].marks} onChange={(v) => setColor('marks', v)} />
          <ColorField label={custom ? 'Needles, bars' : quad ? (scene.quadStyles.every((s) => s === 'digital') ? 'Bars' : scene.quadStyles.includes('digital') ? 'Needles, bars' : 'Needles') : digital ? 'Bar' : 'Needle'} value={scene.colors[theme].live} onChange={(v) => setColor('live', v)} />
          {(custom || (quad ? scene.quadStyles.some((s) => s !== 'analog') : style !== 'analog')) && <ColorField label={quad || custom ? 'Numbers' : 'Number'} value={scene.colors[theme].number} onChange={(v) => setColor('number', v)} />}
          <ColorField label="Warning" value={scene.colors[theme].warn} onChange={(v) => setColor('warn', v)} />
        </div>
        </div>
      </Section>

      <OutlineSettings scene={scene} theme={theme} edit={edit} />

      <OwnAnimations scene={scene} image={image} theme={theme} edit={edit} />

      <Section title="Face picture" tour="picture">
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

      <Section title="Readability" tour="rest">
        {warnings.length ? <ul className="warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          : <p className="hint">No problems found in the day or night colors. Sunlight still needs checking on the real screen.</p>}
      </Section>
      {children}
    </div>
  )
})
