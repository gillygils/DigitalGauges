import { OUTLINE_WIDTH, newOutline, type Outline, type Scene, type Theme } from '../gauge/scene.ts'
import { Choice, ColorField, Range, Section, Switch } from './fields.tsx'
import type { Edit } from './useScene.ts'

/** An edge around the numbers of a face. */
export function OutlineSettings({ scene, theme, edit }: { scene: Scene; theme: Theme; edit: Edit }) {
  const o = scene.outline
  const set = (patch: Partial<Outline>, tag?: string) => edit((s) => ({ ...s, outline: { ...(s.outline ?? newOutline(s.colors)), ...patch } }), tag)
  return (
    <Section title="Outline">
      <div>
        <Switch label="Outline the numbers" checked={!!o} onChange={(on) => edit((s) => ({ ...s, outline: on ? newOutline(s.colors) : null }))} />
        {o && <Choice label="Around" value={o.on} onChange={(on) => set({ on })} options={[{ value: 'numbers', label: 'Numbers' }, { value: 'all', label: 'All words' }]} />}
      </div>
      {o && <>
        <div className="slider">
          <label htmlFor="outline-width">Thickness</label>
          <Range id="outline-width" min={OUTLINE_WIDTH[0]} max={OUTLINE_WIDTH[1]} step={1} value={o.width} onChange={(e) => set({ width: e.target.valueAsNumber }, 'outline-width')} />
        </div>
        <div className="colors"><ColorField label={theme === 'day' ? 'Outline, day' : 'Outline, night'} value={o[theme]} onChange={(v) => set({ [theme]: v }, `outline-${theme}`)} /></div>
        {o[theme].toUpperCase() === scene.colors[theme].face.toUpperCase() && <p className="hint">It has the same color as the face now, so it only shows where a number is on top of something else.</p>}
      </>}
    </Section>
  )
}
