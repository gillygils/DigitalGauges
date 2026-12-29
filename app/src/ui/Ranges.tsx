import { BANDS_BAR, MAX_RANGES, addRange, exampleBands, rangeNotes, type Bands, type BandsBar, type Range } from '../gauge/bands.ts'
import type { Reading, Theme } from '../gauge/scene.ts'
import { getSource, getUnit } from '../gauge/sources.ts'
import { NumberColor } from './NumberColor.tsx'
import { ColorField, NumberField, Section, SelectField, Switch } from './fields.tsx'

interface Props {
  reading: Reading
  title: string
  theme: Theme
  step: number
  /** What the face shows this reading with. */
  has: { bar: boolean; needle: boolean; number: boolean }
  onChange: (bands: Bands | null, tag?: string) => void
  onPatch: (patch: Partial<Reading>) => void
}

/** Different colors for different parts of a reading, such as rich, good and lean AFR. */
export function Ranges({ reading: r, title, theme, step, has, onChange, onPatch }: Props) {
  const b = r.bands
  const unit = getUnit(getSource(r.source), r.unit)
  const name = unit.id === 'afr' ? 'AFR' : unit.divideLabels ? 'RPM' : unit.label
  const set = (patch: Partial<Bands>, tag?: string) => b && onChange({ ...b, ...patch }, tag)
  const change = (i: number, patch: Partial<Range>, tag?: string) => set({ list: b!.list.map((x, j) => (j === i ? { ...x, ...patch } : x)) }, tag)
  const edge = (i: number, patch: Partial<Range>): string | null => {
    const next = { ...b!.list[i], ...patch }
    if (next.from >= next.to) return '"From" must be below "to".'
    change(i, patch)
    return null
  }
  const notes = rangeNotes(r)

  return (
    <Section title={title}>
      <div className="block" data-tour="ranges">
      {!b?.list.length ? <>
        <p className="hint">Give parts of this reading their own colors, for example one color for low, one for normal and one for high.</p>
        <div className="buttons"><button className="btn" data-pick="add-ranges" onClick={() => onChange(exampleBands(r))}>Add color ranges</button></div>
      </> : <>
        <p className="hint">These start as an example. Set them for your engine{r.source === 'lambda' ? ' and fuel' : ''}. The colors are for {theme === 'day' ? 'day' : 'night'}; switch to {theme === 'day' ? 'Night' : 'Day'} above to set the others.</p>
        {b.list.map((x, i) => (
          <fieldset key={`${i}/${b.list.length}`} className="range" data-pick={i === 0 ? 'range-color' : undefined}>
            <legend>Range {i + 1}</legend>
            <ColorField label="Color" value={x.color[theme]} onChange={(v) => change(i, { color: { ...x.color, [theme]: v } }, `range-${i}-${theme}`)} />
            <button className="btn small" aria-label={`Remove range ${i + 1}`} onClick={() => (b.list.length === 1 ? onChange(null) : set({ list: b.list.filter((_, j) => j !== i) }))}>Remove</button>
            <NumberField label={`From (${name})`} value={x.from} step={step} onCommit={(v) => edge(i, { from: v })} />
            <NumberField label="To" value={x.to} step={step} onCommit={(v) => edge(i, { to: v })} />
          </fieldset>
        ))}
        {notes.length > 0 && <ul className="warnings">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <div className="buttons">
          <button className="btn" disabled={b.list.length >= MAX_RANGES} onClick={() => onChange(addRange(r, b))}>Add a range</button>
          <button className="btn" onClick={() => onChange(null)}>Remove all</button>
        </div>
      </>}
      </div>
      {!!b?.list.length && <div className="block" data-tour="show-colors">
        <h3>Show the colors</h3>
        <div>
          {has.bar && <SelectField pick="on-the-bar" label="On the bar" value={b.bar} options={BANDS_BAR.map((o) => ({ value: o.id, label: o.name }))} onChange={(v) => set({ bar: v as BandsBar })} />}
          {has.needle && <Switch label="On the needle" checked={b.needle} onChange={(needle) => set({ needle })} />}
          {has.number && <NumberColor reading={r} onChange={onPatch} />}
          {(has.bar || has.needle) && <Switch label="Strip along the scale" checked={b.strip} onChange={(strip) => set({ strip })} />}
        </div>
        {(r.warnHigh !== null || r.warnLow !== null) && <p className="hint">Inside a range its color is used, even past a warning limit. The words HIGH and LOW still show.</p>}
      </div>}
    </Section>
  )
}
