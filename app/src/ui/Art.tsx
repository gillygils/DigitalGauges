// Placeholder drawings for the first setup. Replace them with pictures of the
// real gauge and board once their 3D files are ready.
import type { ReactNode } from 'react'

const Frame = ({ children, label }: { children: ReactNode; label: string }) =>
  <svg className="art" viewBox="0 0 320 240" role="img" aria-label={label}>{children}</svg>

/** A round gauge with its face, centered on a point. */
function Round({ x, y, r, lit = true }: { x: number; y: number; r: number; lit?: boolean }) {
  const at = (deg: number, k: number) => { const a = (deg * Math.PI) / 180; return `${x + Math.cos(a) * r * k} ${y + Math.sin(a) * r * k}` }
  return <g>
    <circle cx={x} cy={y} r={r * 1.12} className="solid" />
    <circle cx={x} cy={y} r={r} className="screen" />
    {lit && <>
      <path className="track" d={`M${at(135, 0.82)}A${r * 0.82} ${r * 0.82} 0 1 1 ${at(45, 0.82)}`} style={{ strokeWidth: r * 0.13 }} />
      <path className="live" d={`M${at(135, 0.82)}A${r * 0.82} ${r * 0.82} 0 1 1 ${at(320, 0.82)}`} style={{ strokeWidth: r * 0.13 }} pathLength={1} />
      <text x={x} y={y + r * 0.2} textAnchor="middle" style={{ fontSize: r * 0.58 }}>12.0</text>
    </>}
  </g>
}

export const ArtHello = () => <Frame label="A round gauge showing a number"><Round x={160} y={120} r={92} /></Frame>

export const ArtWire = () => <Frame label="A cable going from the gauge to its power and sensors">
  <Round x={92} y={104} r={58} lit={false} />
  <path className="cable" d="M92 169v18a22 22 0 0 0 22 22h68a22 22 0 0 0 22-22v-28" />
  <rect className="solid" x={194} y={146} width={20} height={16} rx={3} />
  <rect className="solid" x={176} y={74} width={104} height={72} rx={12} />
  <path className="thin" d="M196 94h34M196 110h22" />
  <circle className="accent" cx={260} cy={94} r={4} />
  <path className="move" d="M204 186v-14M198 178l6-6 6 6" />
</Frame>

export const ArtPower = () => <Frame label="Turning the ignition on, and the gauge lighting up">
  <circle className="solid" cx={84} cy={120} r={50} />
  <circle className="thin" cx={84} cy={120} r={34} />
  <g className="turn"><rect className="fill" x={79} y={94} width={10} height={52} rx={5} /></g>
  <path className="accent-line" d="M84 56a64 64 0 0 1 55 32M141 74l-1 15-14-4" />
  <Round x={236} y={120} r={56} />
</Frame>

export const ArtPair = () => <Frame label="A phone close to the gauge, connecting by Bluetooth">
  <Round x={92} y={120} r={60} />
  {[0, 1, 2].map((i) => <path key={i} className="wave" style={{ animationDelay: `${i * 0.25}s` }} d={`M${174 + i * 13} ${106 - i * 7}a${20 + i * 10} ${20 + i * 10} 0 0 1 0 ${28 + i * 14}`} />)}
  <rect className="solid" x={230} y={54} width={68} height={132} rx={14} />
  <path className="thin" d="M255 66h18" />
  <path className="accent-line" d="M255 108l18 18-9 8v-32l9 8-18 18" />
</Frame>
