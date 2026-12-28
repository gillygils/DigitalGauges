import type { PointerEvent } from 'react'
import { curveAt, readingAt, toShown, type Sensor } from '../sensors/setup.ts'

const W = 400, H = 190, LEFT = 46, RIGHT = 12, TOP = 14, BOTTOM = 30

/** Round values for an axis, about four of them. */
function marks(lo: number, hi: number): number[] {
  const rough = (hi - lo) / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((s) => s >= rough)!
  const out: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(6)) + 0)
  return out
}

/** Voltage across, reading up. Touch it to try a voltage. */
export function Curve({ sensor: s, volts, top, onVolts }: { sensor: Sensor; volts: number; top: number; onVolts: (v: number) => void }) {
  const at = (v: number) => toShown(s, curveAt(s.points, v) - s.zero)
  const from = Math.max(0, s.minVolts), to = Math.min(top, s.maxVolts)
  const bends = [from, ...s.points.map((p) => p[0]).filter((v) => v > from && v < to), to]
  const values = bends.map(at)
  const lo = Math.min(...values), hi = Math.max(...values)
  const pad = (hi - lo || 1) * 0.06
  const x = (v: number) => LEFT + (v / top) * (W - LEFT - RIGHT)
  const y = (v: number) => H - BOTTOM - ((v - lo + pad) / (hi - lo + 2 * pad || 1)) * (H - TOP - BOTTOM)
  const now = readingAt(s, volts)
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && !e.buttons) return
    const b = e.currentTarget.getBoundingClientRect()
    const v = ((((e.clientX - b.left) / b.width) * W - LEFT) / (W - LEFT - RIGHT)) * top
    onVolts(Math.round(Math.min(top, Math.max(0, v)) * 100) / 100)
  }
  return (
    <svg className="curve" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
      {marks(lo, hi).map((v) => <g key={v}>
        <path className="grid" d={`M${LEFT} ${y(v)}H${W - RIGHT}`} />
        <text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{v}</text>
      </g>)}
      {marks(0, top).map((v) => <text key={v} x={x(v)} y={H - 10} textAnchor="middle">{v} V</text>)}
      <path className="cursor" d={`M${x(volts)} ${TOP}V${H - BOTTOM}`} />
      <path className="line" d={`M${bends.map((v, i) => `${x(v)} ${y(values[i])}`).join('L')}`} />
      {now !== null && <circle className="dot" cx={x(volts)} cy={y(toShown(s, now))} r={6} />}
    </svg>
  )
}
