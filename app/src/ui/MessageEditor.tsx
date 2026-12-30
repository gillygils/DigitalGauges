import { useState } from 'react'
import { formatValue } from '../gauge/layout.ts'
import { sourceOf } from '../gauge/sources.ts'
import { MAX_ID, messageError, messageProblems, messageValue, type Message } from '../sensors/setup.ts'
import { Choice, NumberField, Section, Switch } from './fields.tsx'

const hex = (n: number, digits = 0) => n.toString(16).toUpperCase().padStart(digits, '0')
const SAMPLE = [0x12, 0x5a, 0x00, 0x3c, 0x00, 0x80, 0x01, 0xff]

/** Where a reading sits in one of the car's own messages. */
export function MessageEditor({ m, change, remove, onFind }: { m: Message; change: (m: Message) => void; remove: () => void; onFind: () => void }) {
  const [number, setNumber] = useState(hex(m.id))
  const [sample, setSample] = useState(SAMPLE)
  const [error, setError] = useState<string | null>(null)
  // The gauge works in one unit for each usual reading, such as °C and km/h. A reading of the user's own has just one.
  const source = sourceOf(m), base = source.units.find((u) => u.scale === 1 && !u.offset) ?? source.units[0], unit = base.id === 'rpm' ? 'rpm' : base.label
  /** Applies a change, or says why the gauge could not use it. */
  const set = (patch: Partial<Message>): string | null => {
    const next = { ...m, ...patch, example: false }
    const problem = messageError(next)
    if (!problem) change(next)
    return problem
  }
  // Typing in whole bytes gives up the few bits that were found.
  const place = (patch: Partial<Message>) => setError(set(patch))
  const commitId = () => {
    const text = number.trim().replace(/^0x/i, '')
    const problem = /^[0-9a-f]{1,8}$/i.test(text) ? (parseInt(text, 16) === m.id ? null : set({ id: parseInt(text, 16) })) : 'Use only the digits 0-9 and letters A-F.'
    setError(problem)
    if (!problem) setNumber(hex(parseInt(text, 16)))
  }
  const v = messageValue(m, sample)!
  const last = m.byte + m.bytes - 1

  return <>
    <Section title={source.name}>
      <p className="hint">Your car's computers send each other numbered messages of 8 bytes. Say which message holds this reading, and which bytes. Look for a list for your exact car, often called a CAN or DBC list.</p>
      <div className="buttons"><button className="btn main" onClick={onFind}>Find it for me</button></div>
      {messageProblems(m).length > 0 && <ul className="warnings">{messageProblems(m).map((p) => <li key={p}>{p}</li>)}</ul>}
      <div>
        <div className="field">
          <label htmlFor="message-id">Message number (hex)</label>
          <input id="message-id" value={number} maxLength={10} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setNumber(e.target.value)}
            onBlur={commitId} onKeyDown={(e) => e.key === 'Enter' && commitId()} />
        </div>
        <Switch label="Long message number (29-bit)" checked={m.extended} onChange={(extended) => place({ extended, id: Math.min(m.id, MAX_ID(extended)) })} />
      </div>
      <h3>Where it starts</h3>
      <div className="bytes" role="group" aria-label="First byte of the value">
        {sample.map((b, i) => <button key={i} aria-pressed={i === m.byte} aria-label={`Start at byte ${i}`} className={i >= m.byte && i <= last ? 'in' : undefined} onClick={() => place({ byte: i })}>
          <small>{i}</small><b>{hex(b, 2)}</b>
        </button>)}
      </div>
      <p className="hint">Tap the first byte. Bytes count from 0. The lit ones make up the value.</p>
      <div>
        <Choice label="Bytes" value={String(m.bytes)} options={['1', '2', '3', '4'].map((x) => ({ value: x, label: x }))} onChange={(x) => place({ bytes: Number(x), shift: 0, bits: 8 * Number(x) })} />
        <Choice label="Uses" value={m.shift || m.bits !== 8 * m.bytes ? 'some' : 'all'} options={[{ value: 'all', label: 'All bits' }, { value: 'some', label: 'Some bits' }]} onChange={(v) => place(v === 'all' ? { shift: 0, bits: 8 * m.bytes } : { bits: 8 * m.bytes - 1 })} />
        {(m.shift > 0 || m.bits !== 8 * m.bytes) && <>
          <NumberField label="Skip low bits" value={m.shift} step={1} onCommit={(shift) => set({ shift: Math.round(shift) })} />
          <NumberField label="Then use bits" value={m.bits} step={1} onCommit={(bits) => set({ bits: Math.round(bits) })} />
        </>}
        {m.bytes > 1 && <Switch label="Low byte first" checked={m.little} onChange={(little) => place({ little })} />}
        <Switch label="Can go below zero (signed)" checked={m.signed} onChange={(signed) => place({ signed })} />
        <NumberField label="Times" value={m.scale} step={0.1} onCommit={(scale) => set({ scale })} />
        <NumberField label="Then add" value={m.offset} step={1} onCommit={(offset) => set({ offset })} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint">Lists call these the scale and the offset. The result must be in {unit || 'the unit you want to show'}.</p>
    </Section>

    <Section title="Try it">
      <p className="hint">A preview in the app only. Type a message you recorded, or keep this made-up one.</p>
      <div className="try">
        <div className="field">
          <label htmlFor="message-sample">Message to try</label>
          <input id="message-sample" className="wide" defaultValue={sample.map((b) => hex(b, 2)).join(' ')} maxLength={30} autoComplete="off" spellCheck={false}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 16).padEnd(16, '0')
              setSample(Array.from({ length: 8 }, (_, i) => parseInt(digits.slice(i * 2, i * 2 + 2), 16)))
            }} />
        </div>
        <p className="reads" role="status"><span>The gauge would show</span> <strong>{formatValue(v, m.custom ? base.decimals : 1)} {unit}</strong></p>
      </div>
      <p className="hint">If the car stops sending the message for a second, the gauge shows no data.</p>
      <div className="buttons"><button className="btn" onClick={remove}>Stop reading it from the car</button></div>
    </Section>
  </>
}
