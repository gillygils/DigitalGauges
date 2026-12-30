import { useEffect, useRef, type KeyboardEvent } from 'react'

const ROW = 56

/** A list that scrolls under a window in its middle, like a clock's alarm wheel. */
export function Wheel<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string; note?: string }[]; onChange: (v: T) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const at = options.findIndex((o) => o.value === value)
  const go = (i: number, smooth = true) => box.current?.scrollTo({ top: i * ROW, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' })
  useEffect(() => { go(at, false) }, []) // Only where it starts. After that the finger decides.
  const key = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : null
    if (to === null) return
    e.preventDefault()
    go(Math.min(options.length - 1, Math.max(0, to)))
  }
  return (
    <div className="wheel">
      <div ref={box} className="wheel-list" role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={`wheel-${value}`} onKeyDown={key}
        onScroll={(e) => {
          const next = options[Math.min(options.length - 1, Math.max(0, Math.round(e.currentTarget.scrollTop / ROW)))]
          if (next.value !== value) onChange(next.value)
        }}>
        {options.map((o, i) => (
          <div key={o.value} id={`wheel-${o.value}`} role="option" aria-selected={o.value === value} onClick={() => go(i)}>
            <span>{o.label}</span>{o.note && <small>{o.note}</small>}
          </div>
        ))}
      </div>
    </div>
  )
}
