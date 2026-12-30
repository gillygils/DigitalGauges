import type { Reading } from '../gauge/scene.ts'
import { SelectField } from './fields.tsx'

/** Whether a reading's number keeps one color, or changes. */
export function NumberColor({ reading: r, onChange }: { reading: Reading; onChange: (patch: Partial<Reading>) => void }) {
  const ranges = !!r.bands?.list.length
  const value = r.fixedNumber ? 'same' : ranges && r.bands!.number ? 'ranges' : 'warnings'
  return <SelectField pick="number-color" label="Number color" value={value}
    options={[{ value: 'same', label: 'Always the same' }, { value: 'warnings', label: 'Changes at warnings' }, ...(ranges ? [{ value: 'ranges', label: 'Follows the ranges' }] : [])]}
    onChange={(v) => onChange({ fixedNumber: v === 'same', ...(ranges && v !== 'same' ? { bands: { ...r.bands!, number: v === 'ranges' } } : {}) })} />
}
