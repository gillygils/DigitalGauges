import { addItem, copyItem, itemNames, reorder, resize, sizeLimits, sizeOf } from '../gauge/edit.ts'
import { FONTS, type FontId } from '../gauge/fonts.ts'
import { LIMITS, MAX_ITEMS, MAX_SWEEP, MIN_SWEEP, type Item, type ItemType, type Words } from '../gauge/items.ts'
import { C } from '../gauge/layout.ts'
import { BARS, WARN_STYLES, editReading, type Custom, type Palette, type Scene, type Theme, type WarnStyle } from '../gauge/scene.ts'
import { NEEDLES, SHAPED } from '../gauge/needles.ts'
import { sourceOf, nameInText } from '../gauge/sources.ts'
import { ColorField, LimitedField, Section, SelectField, Switch } from './fields.tsx'
import { NumberColor } from './NumberColor.tsx'
import { OwnNeedle } from './OwnNeedle.tsx'
import { editItem, pickItem, type PickPart } from './PartEditor.tsx'
import type { Edit } from './useScene.ts'

const ADD: { type: ItemType; label: string }[] = [
  { type: 'number', label: 'Number' }, { type: 'dial', label: 'Dial' }, { type: 'bar', label: 'Bar' },
  { type: 'words', label: 'Words' }, { type: 'alert', label: 'Warning word' }, { type: 'line', label: 'Line' },
]
const SHOW: { value: Words; label: string }[] = [
  { value: 'both', label: 'Name and unit' }, { value: 'name', label: 'Name' }, { value: 'unit', label: 'Unit' },
  { value: 'min', label: 'Lowest value' }, { value: 'max', label: 'Highest value' }, { value: 'own', label: 'My own words' },
]
const SIZE_LABEL: Record<ItemType, string> = { dial: 'Size', bar: 'Size', number: 'Size', words: 'Size', alert: 'Size', line: 'Length' }
/** The scene color a part uses until it has its own. */
const ROLE: Partial<Record<ItemType, keyof Palette>> = { dial: 'live', bar: 'live', number: 'number', words: 'marks', line: 'marks' }

interface Props {
  face: Custom
  part: Item | null
  onPart: PickPart
  edit: Edit
  selected: number
  theme: Theme
  scene: Scene
}

export function PartPanel({ face, part, onPart, edit, selected, theme, scene }: Props) {
  const setFace = (make: (f: Custom) => Custom) => edit((s) => (s.custom ? { ...s, custom: make(s.custom) } : s))
  /** Adds a part and selects it. */
  const grow = (make: (f: Custom) => Custom) => {
    const next = make(face)
    setFace(() => next)
    pickItem(onPart, next, next.items.at(-1)!.id)
  }
  const full = face.items.length >= MAX_ITEMS
  // New parts match the lettering already on the face.
  const lettering = (): FontId => {
    const like = part && 'font' in part ? part : face.items.find((it) => 'font' in it)
    return like && 'font' in like ? like.font : 'Barlow Condensed'
  }

  return (
    <>
      <Section title="Part" tour="rest">
        {face.items.length > 0 && <SelectField label="Selected" value={String(part?.id ?? '')}
          options={[{ value: '', label: 'None' }, ...itemNames(face).map((n) => ({ value: String(n.id), label: n.name }))]}
          onChange={(v) => pickItem(onPart, face, v ? Number(v) : null)} />}
        {part ? <PartFields key={part.id} it={part} face={face} edit={edit} onPart={onPart} theme={theme} scene={scene} />
          : <p className="hint">{face.items.length ? 'Tap a part on the gauge to select it, then drag it. Drag the white dot to resize it. Tap again to reach a part underneath.'
            : 'The screen is empty. Add a part below.'}</p>}
        {part && <div className="buttons">
          <button className="btn" disabled={full} onClick={() => grow((f) => copyItem(f, part.id))}>Copy</button>
          <button className="btn" disabled={face.items.at(-1)?.id === part.id} onClick={() => setFace((f) => reorder(f, part.id, 1))}>Forward</button>
          <button className="btn" disabled={face.items[0]?.id === part.id} onClick={() => setFace((f) => reorder(f, part.id, -1))}>Back</button>
          <button className="btn" onClick={() => { onPart(null); setFace((f) => ({ ...f, items: f.items.filter((i) => i.id !== part.id) })) }}>Delete</button>
        </div>}
      </Section>

      <Section title="Add a part">
        <div className="buttons">
          {ADD.map((a) => <button key={a.type} className="btn" disabled={full} onClick={() => grow((f) => addItem(f, a.type, selected, lettering()))}>{a.label}</button>)}
        </div>
        <p className="hint">{full ? `A face can have up to ${MAX_ITEMS} parts.` : `New parts show ${nameInText(sourceOf(face.readings[selected]))}. Choose another reading under Readings first to change that.`}</p>
      </Section>
    </>
  )
}

/** Shapes start out shorter than the plain needle, and it gets its length back. */
const lengthFor = (it: { needle: number; shape?: string }, to: string): number => {
  const plain = (s?: string) => !s || s === 'plain'
  return plain(it.shape) === plain(to) ? it.needle : Math.min(LIMITS.needle[1], Math.max(10, Math.round(plain(to) ? it.needle / SHAPED : it.needle * SHAPED)))
}

/** Angles on screen count clockwise from the top, like a clock. */
const fromTop = (deg: number) => (((deg + 90) % 360) + 360) % 360
const fromRight = (deg: number) => (deg + 270) % 360

function PartFields({ it, face, edit, onPart, theme, scene }: { it: Item; face: Custom; edit: Edit; onPart: PickPart; theme: Theme; scene: Scene }) {
  const { colors } = scene
  const change = (make: (i: Item) => Item, tag?: string) => editItem(edit, it.id, make, tag)
  const set = (patch: object, tag?: string) => change((i) => ({ ...i, ...patch }) as Item, tag)
  const shows = it.type !== 'line' && !(it.type === 'words' && it.show === 'own')
  const role = ROLE[it.type]
  const plus = (on: boolean, value: number) => (on ? value : 0)

  return (
    <div>
      {shows && face.readings.length > 1 && <SelectField label="Reading" value={String(it.reading)}
        options={face.readings.map((r, i) => ({ value: String(i), label: sourceOf(r).name }))}
        onChange={(v) => { set({ reading: Number(v) }); onPart(it.id, Number(v)) }} />}

      {it.type === 'words' && <>
        <SelectField label="Show" value={it.show} options={SHOW} onChange={(v) => set({ show: v, ...(v === 'own' && !it.text ? { text: 'TEXT' } : {}) })} />
        {it.show === 'own' && <div className="field">
          <label htmlFor="own-words">Words</label>
          <input id="own-words" value={it.text} maxLength={24} autoComplete="off" onChange={(e) => set({ text: e.target.value }, `words-${it.id}`)} />
        </div>}
      </>}

      <LimitedField label={SIZE_LABEL[it.type]} value={sizeOf(it)} step={it.type === 'words' || it.type === 'alert' ? 1 : 2} limits={sizeLimits(it)} onChange={(v) => change((i) => resize(i, v))} />
      <LimitedField label="Across" value={it.x} limits={LIMITS.x} onChange={(x) => set({ x })} />
      <LimitedField label="Down" value={it.y} limits={LIMITS.y} onChange={(y) => set({ y })} />
      <div className="field">
        <span className="hint">The middle is {C} across, {C} down.</span>
        <button className="btn" disabled={it.x === C && it.y === C} onClick={() => set({ x: C, y: C })}>Center it</button>
      </div>

      {(it.type === 'dial' || it.type === 'bar') && <>
        <LimitedField label="Starts at (degrees from top)" value={fromTop(it.start)} step={5} limits={[0, 360]} onChange={(v) => set({ start: fromRight(v) })} />
        <LimitedField label="Covers (degrees)" value={Math.abs(it.sweep)} step={5} limits={[MIN_SWEEP, MAX_SWEEP]} onChange={(v) => set({ sweep: Math.sign(it.sweep) * v })} />
        <Switch label="Runs the other way" checked={it.sweep < 0} onChange={() => set({ start: (it.start + it.sweep + 360) % 360, sweep: -it.sweep })} />
      </>}

      {it.type === 'bar' && <>
        <SelectField label="Bar look" value={it.look} options={BARS.filter((b) => b.id !== 'none').map((b) => ({ value: b.id, label: b.name }))} onChange={(look) => set({ look })} />
        {it.look !== 'thin' && <LimitedField label="Thickness" value={it.thick} step={2} limits={LIMITS.thick} onChange={(thick) => set({ thick })} />}
        {it.look !== 'marker' && !(face.readings[it.reading].bands?.list.length && face.readings[it.reading].bands!.bar !== 'off') && <SelectField label="In a warning" value={face.readings[it.reading].warnBar} options={WARN_STYLES.map((w) => ({ value: w.id, label: w.name }))}
          onChange={(v) => edit((s) => editReading(s, it.reading, (r) => ({ ...r, warnBar: v as WarnStyle })))} />}
        <Switch label="Scale marks" checked={it.marks} onChange={(marks) => set({ marks })} />
      </>}

      {it.type === 'dial' && <>
        <Switch label="Needle" checked={it.needle > 0} onChange={(on) => set({ needle: plus(on, Math.round(it.r * 0.83)) })} />
        {it.needle > 0 && <LimitedField label="Needle length" value={it.needle} step={2} limits={[10, LIMITS.needle[1]]} onChange={(needle) => set({ needle })} />}
        {it.needle > 0 && <SelectField label="Needle shape" value={it.shape ?? 'plain'} options={[...NEEDLES.map((n) => ({ value: n.id as string, label: n.name })), ...(scene.needlePicture ? [{ value: 'own', label: 'My picture' }] : [])]} onChange={(shape) => set({ shape, needle: lengthFor(it, shape) })} />}
        {it.needle > 0 && <OwnNeedle scene={scene} theme={theme} edit={edit} active={it.shape === 'own'}
          use={(s) => (s.custom ? { ...s, custom: { ...s.custom, items: s.custom.items.map((i) => (i.id === it.id && i.type === 'dial' ? { ...i, shape: 'own', needle: lengthFor(i, 'own') } : i)) } } : s)} />}
        <Switch label="Scale marks" checked={it.marks} onChange={(marks) => set({ marks })} />
        {it.marks && <LimitedField label="Steps between long marks" value={it.minor} limits={LIMITS.minor} onChange={(v) => set({ minor: Math.round(v) })} />}
        <Switch label="Warning band" checked={it.zones} onChange={(zones) => set({ zones })} />
        <Switch label="Labels" checked={it.labelEvery > 0} onChange={(on) => set({ labelEvery: plus(on, 1) })} />
        {it.labelEvery > 0 && <>
          <LimitedField label="Label size" value={it.labelSize} limits={LIMITS.labelSize} onChange={(labelSize) => set({ labelSize })} />
          <SelectField label="Label" value={String(it.labelEvery)} options={[...new Set([1, 2, 3, 4, 5, it.labelEvery])].map((n) => ({ value: String(n), label: n === 1 ? 'Every long mark' : `1 in ${n} long marks` }))}
            onChange={(v) => set({ labelEvery: Number(v) })} />
        </>}
      </>}

      {it.type === 'line' && <>
        <LimitedField label="Angle" value={it.angle} step={15} limits={LIMITS.angle} onChange={(angle) => set({ angle })} />
        <LimitedField label="Thickness" value={it.width} limits={LIMITS.width} onChange={(width) => set({ width })} />
      </>}

      {it.type === 'alert' && <Switch label="Show NO DATA if the sensor fails" checked={!!it.lost}
        onChange={(on) => set(on ? { lost: 'NO DATA', lostSize: Math.max(LIMITS.lostSize[0], Math.round(it.size * 0.77)) } : { lost: '' })} />}

      {'font' in it && <SelectField label="Lettering" value={it.font} options={FONTS.map((f) => ({ value: f.id, label: f.name }))} onChange={(font) => set({ font })} />}

      {it.type === 'number' && <NumberColor reading={face.readings[it.reading]} onChange={(patch) => edit((s) => editReading(s, it.reading, (r) => ({ ...r, ...patch })))} />}

      {role && <>
        <Switch label={it.type === 'dial' ? 'Own needle color' : 'Own color'} checked={!!it.own}
          onChange={(on) => set({ own: on ? { day: colors.day[role], night: colors.night[role] } : null })} />
        {it.own && <ColorField label={theme === 'day' ? 'Day color' : 'Night color'} value={it.own[theme]}
          onChange={(v) => change((i) => ({ ...i, own: i.own && { ...i.own, [theme]: v } }), `own-${it.id}-${theme}`)} />}
      </>}
    </div>
  )
}
