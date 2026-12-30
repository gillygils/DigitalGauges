import type { ReactNode } from 'react'
import { startsError } from '../gauge/animation.ts'
import { FONTS } from '../gauge/fonts.ts'
import { getAnimation } from '../gauge/gallery-animated.ts'
import { animatedUnit, limitError, stageGap, type Reading, type Scene, type Theme } from '../gauge/scene.ts'
import { setTint, tintOf } from '../gauge/tints.ts'
import { sourceOf, getUnit, roundTo } from '../gauge/sources.ts'
import { Choice, ColorField, NumberField, Section, Switch } from './fields.tsx'
import type { Edit } from './useScene.ts'

/** What can be changed about an animated face. */
export function AnimatedSettings({ scene, theme, edit, warnings, children }: { scene: Scene; theme: Theme; edit: Edit; warnings: string[]; children?: ReactNode }) {
  const a = scene.animated!
  const made = getAnimation(a.id)!
  const r = a.reading
  const source = sourceOf(r)
  const unit = getUnit(source, r.unit)
  const gap = stageGap(a)
  const setReading = (patch: Partial<Reading>) => edit((s) => ({ ...s, animated: { ...s.animated!, reading: { ...s.animated!.reading, ...patch } } }))
  const setStart = (i: number, v: number) => {
    const starts = a.starts.map((x, j) => (j === i ? v : x))
    const error = startsError(starts, gap, r)
    if (!error) edit((s) => ({ ...s, animated: { ...s.animated!, starts } }))
    return error
  }
  const setLimit = (patch: Partial<Reading>) => {
    const error = limitError({ ...r, ...patch })
    if (!error) setReading(patch)
    return error
  }
  const setColor = (key: 'number', color: string) =>
    edit((s) => ({ ...s, colors: { ...s.colors, [theme]: { ...s.colors[theme], [key]: color } } }), `color-${theme}-${key}`)

  return (
    <div className="settings">
      <Section title={made.name}>
        <p className="hint">{made.about}</p>
        {source.units.length > 1 && <div><Choice label="Unit" value={r.unit} options={source.units.map((u) => ({ value: u.id, label: u.label }))}
          onChange={(id) => edit((s) => ({ ...s, animated: animatedUnit(s.animated!, id) }))} /></div>}
      </Section>

      <Section title="Stages">
        <p className="hint">Where each part of the animation begins. The first, {made.stages[0].name.toLowerCase()}, covers everything below. Slide the simulated reading to see them.</p>
        <div>
          {made.stages.slice(1).map((s, i) => <NumberField key={`${s.name}/${r.unit}`} label={`${s.name} from`} value={a.starts[i]} step={1} onCommit={(v) => setStart(i, v)} />)}
        </div>
        <div className="buttons"><button className="btn" onClick={() => edit((s) => ({ ...s, animated: { ...s.animated!, starts: made.stages.slice(1).map((x) => roundTo(x.from! * unit.scale + unit.offset, 1)) } }))}>Use the original stages</button></div>
      </Section>

      <Section title="Warnings">
        <div>
          {(['warnLow', 'warnHigh'] as const).map((key) => {
            const low = key === 'warnLow'
            const v = r[key]
            return <div key={key}>
              <Switch label={`Warn when ${low ? 'low' : 'high'}`} checked={v !== null}
                onChange={(on) => setLimit({ [key]: on ? roundTo(r.min + (r.max - r.min) * (low ? 0.15 : 0.85), r.decimals) : null })} />
              {v !== null && <NumberField label={low ? 'At or below' : 'At or above'} value={v} step={1} onCommit={(n) => setLimit({ [key]: n })} />}
            </div>
          })}
        </div>
        <p className="hint">The starting limits are examples. Set them for your {r.source === 'fuel_level' ? 'car' : 'engine'}.</p>
      </Section>

      <Section title="Lettering">
        <div className="fonts">
          {FONTS.map((o) => (
            <button key={o.id} aria-pressed={r.font === o.id} onClick={() => setReading({ font: o.id })}>
              <span style={{ fontFamily: `"${o.id}"`, fontWeight: o.weight, fontSize: Math.round(20 / o.height) }} aria-hidden="true">128</span>
              {o.name}
            </button>
          ))}
        </div>
      </Section>

      <Section title={theme === 'day' ? 'Day colors' : 'Night colors'}>
        <p className="hint">{theme === 'day' ? 'Lighter and darker shades follow by themselves, and so do the night colors you have not chosen.' : 'These follow your day colors until you choose one here.'}</p>
        <div className="colors">
          <ColorField label="Number" value={scene.colors[theme].number} onChange={(v) => setColor('number', v)} />
          {/* A second background would make the file too big for the gauge. */}
          <ColorField label="Background, day and night" value={scene.colors[theme].face} onChange={(v) => edit((s) => ({ ...s,
            colors: { day: { ...s.colors.day, face: v }, night: { ...s.colors.night, face: v } } }), 'animated-face')} />
          {Object.entries(made.tints).map(([id, t]) => <ColorField key={id} label={t.name} value={tintOf(made, a.tints, id)[theme === 'day' ? 0 : 1]}
            onChange={(v) => edit((s) => ({ ...s, animated: setTint(s.animated!, id, theme, v) }), `tint-${id}-${theme}`)} />)}
        </div>
        {(Object.keys(a.tints).length > 0 || JSON.stringify(scene.colors) !== JSON.stringify(made.colors)) && <div className="buttons">
          <button className="btn" onClick={() => edit((s) => ({ ...s, colors: structuredClone(made.colors), animated: { ...s.animated!, tints: {} } }))}>Use the original colors</button>
        </div>}
      </Section>

      {warnings.length > 0 && <Section title="Readability"><ul className="warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Section>}
      {children}
    </div>
  )
}
