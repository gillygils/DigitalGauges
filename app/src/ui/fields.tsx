import { useEffect, useId, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react'

export function Section({ title, tour, children }: { title: string; tour?: string; children: ReactNode }) {
  return <section className="group" data-tour={tour}><h2>{title}</h2>{children}</section>
}

/** A slider whose track is filled up to the thumb. */
export function Range({ min, max, value, ...rest }: { min: number; max: number; value: number } & InputHTMLAttributes<HTMLInputElement>) {
  const at = `${((value - min) / (max - min)) * 100}%`
  return <input type="range" min={min} max={max} value={value} style={{ '--at': at } as CSSProperties} {...rest} />
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="field switch">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

interface NumberProps {
  label: string
  value: number
  step: number
  /** Applies the number, or returns why it cannot be used. */
  onCommit: (v: number) => string | null
}

/** Has its own minus and plus, because phone number pads often lack a minus key. */
export function NumberField({ label, value, step, onCommit }: NumberProps) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setText(String(value)); setError(null) }, [value])

  const commit = (raw: string) => {
    const t = raw.trim().replace(',', '.')
    const v = t === '' ? NaN : Number(t)
    setError(Number.isFinite(v) ? onCommit(v) : 'Enter a number.')
  }
  const nudge = (dir: number) => {
    const next = String(Number((value + dir * step).toFixed(4)))
    setText(next)
    commit(next)
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button aria-label={`Decrease ${label}`} onClick={() => nudge(-1)}>−</button>
        <input id={id} inputMode="decimal" autoComplete="off" value={text}
          aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined}
          onChange={(e) => setText(e.target.value)} onBlur={() => commit(text)}
          onKeyDown={(e) => e.key === 'Enter' && commit(text)} />
        <button aria-label={`Increase ${label}`} onClick={() => nudge(1)}>+</button>
      </div>
      {error && <p className="error" id={`${id}-e`} role="alert">{error}</p>}
    </div>
  )
}

export function SelectField({ label, value, options, onChange, pick }: {
  pick?: string; label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void
}) {
  const id = useId()
  return (
    <div className="field" data-pick={pick}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

/** A number that must stay between two limits. */
export function LimitedField({ label, value, step = 1, limits: [lo, hi], onChange }: {
  label: string; value: number; step?: number; limits: readonly [number, number]; onChange: (v: number) => void
}) {
  return <NumberField label={label} value={value} step={step} onCommit={(v) => {
    if (v < lo || v > hi) return `Choose a number from ${lo} to ${hi}.`
    onChange(v)
    return null
  }} />
}

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void
}) {
  return (
    <div className="field">
      <span className="field-name">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="color">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
    </label>
  )
}

/** Phones hide files with an ending they do not know, so an empty `accept` shows everything. */
export function FileButton({ children, onFile, accept = 'image/*' }: { children: ReactNode; accept?: string; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className="btn" onClick={() => input.current!.click()}>{children}</button>
      <input ref={input} type="file" accept={accept || undefined} hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }} />
    </>
  )
}
