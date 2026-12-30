// What is wired to the gauge, and what each voltage means. It belongs to the
// car, not to a design. The file format and rules are the gauge firmware's
// (firmware/README.md, "Car setup"), with a few extra fields the gauge ignores.
import { SOURCES, getSource, getUnit, type SourceId } from '../gauge/sources.ts'

/** Volts at the sensor, and the value in the source's base unit (kPa, lambda, volts). */
export type CurvePoint = [volts: number, value: number]
export type CarMode = 'off' | 'listen' | 'obd'

export interface Sensor {
  source: SourceId
  /** Place on the sensor board: chip * 4 + pin. */
  input: number
  /** How much the board divides the voltage by. */
  divider: number
  preset: string
  /** Shown while editing. The file always uses the base unit. */
  unit: string
  points: CurvePoint[]
  /** True until made-up starting points are replaced. */
  example: boolean
  /** Counts up from a perfect vacuum, so outside air is taken off. */
  absolute: boolean
  /** The value at rest, taken off every reading. */
  zero: number
  minVolts: number
  maxVolts: number
  smoothMs: number
  /** The output moves with the 5 V supply, which the gauge can correct for. */
  ratiometric: boolean
}

export interface CarSetup {
  sensors: Sensor[]
  car: CarMode
  /** Values picked from the car's own messages by the firmware's tool, kept as they are. */
  signals: Record<string, unknown>[]
}

export const OUTSIDE_AIR = 101.325
const PSI = 6.894757
export const MAX_POINTS = 16
const MAX_BYTES = 3900
const FULL = 5 / 3

/** Inputs on the draft sensor board, by the names in board/SPEC.md. B1 measures the 5 V supply. */
export const SUPPLY_INPUT = 5
export const BATTERY_INPUT = 4
export const inputName = (input: number): string => 'ABC'[input >> 2] + (input & 3)
const DIVIDER = (input: number) => (input === BATTERY_INPUT ? 5.7 : FULL)
const USUAL: Partial<Record<SourceId, number>> = { boost: 0, lambda: 1, fuel_pressure: 2, oil_pressure: 3, battery: BATTERY_INPUT }

/** Readings that come from an added sensor. Speed, RPM and coolant come from the car. */
export const SENSOR_SOURCES: SourceId[] = ['boost', 'lambda', 'oil_pressure', 'fuel_pressure', 'battery', 'fuel_level']
const PRESSURE: SourceId[] = ['boost', 'oil_pressure', 'fuel_pressure']
export const isPressure = (id: SourceId): boolean => PRESSURE.includes(id)

export interface Preset {
  id: string
  name: string
  sources: SourceId[]
  note: string
  points: CurvePoint[]
  absolute?: boolean
  ratiometric?: boolean
  minVolts: number
  maxVolts: number
}

const CHECK = 'Compare it with a trusted gauge before relying on it.'
const common = (psi: number): Preset => ({
  id: `common-${psi}`, name: `0.5-4.5 V, 0-${psi} psi`, sources: ['oil_pressure', 'fuel_pressure'], minVolts: 0.25, maxVolts: 4.75,
  points: [[0.5, 0], [4.5, psi * PSI]],
  note: `The common 3-wire type: 0.5 V at 0 psi and 4.5 V at ${psi} psi. Check that your sensor's listing says the same. ${CHECK}`,
})

export const PRESETS: Preset[] = [
  { id: 'nxp-mpxh6400', name: 'NXP MPXH6400A chip', sources: ['boost'], absolute: true, ratiometric: true, minVolts: 0.1, maxVolts: 4.9,
    points: [20, 400].map((kpa): CurvePoint => [5 * (0.002421 * kpa - 0.00842), kpa]),
    note: `Small chip for a circuit board. Reads about 24 inHg of vacuum to 43 psi of boost. Values from its published formula. ${CHECK}` },
  { id: 'gm-3bar', name: 'GM 3 bar style (12223861)', sources: ['boost'], absolute: true, ratiometric: true, minVolts: 0.1, maxVolts: 4.9,
    points: [[0, 1.1], [5, 315.5]],
    note: `Reads vacuum to about 31 psi of boost. Values published by sellers of this style. A cheap copy may differ. ${CHECK}` },
  { id: 'aem-50psia', name: 'AEM 3.5 bar (30-2130-50)', sources: ['boost'], absolute: true, minVolts: 0.25, maxVolts: 4.75,
    points: [[0.5, 0], [4.5, 50 * PSI]],
    note: `Reads full vacuum to 35.3 psi of boost. Values published by sellers. ${CHECK}` },
  { id: 'wideband-10-20', name: 'Wideband, 0-5 V = 10-20 AFR', sources: ['lambda'], minVolts: 0.05, maxVolts: 5.2,
    points: [[0, 10 / 14.7], [5, 20 / 14.7]],
    note: 'For a wideband gauge or controller with this output, such as the Spartan 3 as sold. It read correctly in a car test. Compare yours with the wideband\'s own display.' },
  common(100), common(150),
  { id: 'battery', name: 'Car battery wire', sources: ['battery'], minVolts: 5, maxVolts: 18, points: [[0, 0], [20, 20]],
    note: 'Measured on the board\'s own battery input. Never connect 12 V to any other input.' },
]

/** Starting points for an unknown sensor. They only show what to fill in. */
const example = (source: SourceId): CurvePoint[] =>
  source === 'lambda' ? [[0, 10 / 14.7], [5, 20 / 14.7]] : source === 'battery' ? [[0, 0], [20, 20]] : source === 'fuel_level' ? [[0.5, 0], [4.5, 100]] : [[0.5, 0], [4.5, 100 * PSI]]

export const presetsFor = (source: SourceId): Preset[] => PRESETS.filter((p) => p.sources.includes(source))
export const getPreset = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id)

/** Changes to a known sensor, or to one the user describes. */
export function withPreset(s: Sensor, id: string): Sensor {
  const p = getPreset(id)
  if (!p) return { ...s, preset: 'own', points: example(s.source), example: true, absolute: false, zero: 0, ratiometric: false,
    minVolts: s.source === 'battery' ? 5 : 0.2, maxVolts: s.source === 'battery' ? 18 : 4.8 }
  return { ...s, preset: p.id, points: structuredClone(p.points), example: false, absolute: !!p.absolute, zero: p.absolute ? OUTSIDE_AIR : 0,
    ratiometric: !!p.ratiometric, minVolts: p.minVolts, maxVolts: p.maxVolts }
}

const usesSupply = (setup: CarSetup) => setup.sensors.some((s) => s.ratiometric)

/** Whether a sensor of this kind may be wired to an input. */
export const inputFits = (source: SourceId, input: number): boolean =>
  source === 'battery' ? input === BATTERY_INPUT : input !== BATTERY_INPUT && input !== SUPPLY_INPUT

export function freeInputs(setup: CarSetup, source: SourceId, except?: Sensor): number[] {
  const taken = setup.sensors.filter((s) => s !== except).map((s) => s.input)
  return Array.from({ length: 12 }, (_, i) => i).filter((i) => inputFits(source, i) && !taken.includes(i))
}

export function addSensor(setup: CarSetup, source: SourceId): CarSetup {
  const free = freeInputs(setup, source)
  if (!free.length || setup.sensors.some((s) => s.source === source)) return setup
  const usual = USUAL[source]
  const input = usual !== undefined && free.includes(usual) ? usual : free[0]
  const blank: Sensor = { source, input, divider: DIVIDER(input), preset: 'own', unit: getSource(source).units[0].id, points: [], example: false,
    absolute: false, zero: 0, minVolts: 0, maxVolts: 5, smoothMs: 50, ratiometric: false }
  return { ...setup, sensors: [...setup.sensors, withPreset(blank, presetsFor(source)[0]?.id ?? 'own')] }
}

export const moveInput = (s: Sensor, input: number): Sensor => ({ ...s, input, divider: DIVIDER(input) })

/** The curve alone, before the resting value is taken off. The ends carry on in a straight line. */
export function curveAt(points: CurvePoint[], volts: number): number {
  let i = 1
  while (i < points.length - 1 && volts > points[i][0]) i++
  const [[v0, x0], [v1, x1]] = [points[i - 1], points[i]]
  return x0 + ((volts - v0) / (v1 - v0)) * (x1 - x0)
}

/** The reading in the base unit, or null where the gauge shows no data. Same sum as the firmware. */
export const readingAt = (s: Sensor, volts: number): number | null =>
  volts < s.minVolts || volts > s.maxVolts ? null : curveAt(s.points, volts) - s.zero

/** The voltage that gives a value on the curve, or null if none does. */
export function voltsFor(points: CurvePoint[], value: number): number | null {
  for (let i = 1; i < points.length; i++) {
    const [[v0, x0], [v1, x1]] = [points[i - 1], points[i]]
    const t = (value - x0) / (x1 - x0)
    if (x1 !== x0 && (t >= 0 || i === 1) && (t <= 1 || i === points.length - 1)) return v0 + t * (v1 - v0)
  }
  return null
}

const unitOf = (s: Sensor) => getUnit(getSource(s.source), s.unit)
/** Between the base unit and the unit on screen. */
export const toShown = (s: Sensor, value: number): number => value * unitOf(s).scale + unitOf(s).offset
export const toBase = (s: Sensor, shown: number): number => (shown - unitOf(s).offset) / unitOf(s).scale

export function pointsError(points: CurvePoint[]): string | null {
  if (points.length < 2) return 'A sensor needs at least two points.'
  if (points.length > MAX_POINTS) return `The gauge can use ${MAX_POINTS} points at most.`
  if (points.some((p) => !p.every(Number.isFinite) || p[0] < -1 || p[0] > 100 || Math.abs(p[1]) > 1e6)) return 'Enter a number the gauge can use.'
  if (points.some((p, i) => i > 0 && p[0] < points[i - 1][0] + 0.002)) return 'The volts must go up from one point to the next.'
  return null
}

/** Sets the resting value from the voltage measured with the engine off. Returns why it cannot be right. */
export function zeroFrom(s: Sensor, volts: number): { sensor: Sensor } | { error: string } {
  if (volts < s.minVolts || volts > s.maxVolts) return { error: `That is outside the allowed ${s.minVolts} to ${s.maxVolts} V. Check the wiring.` }
  const zero = curveAt(s.points, volts)
  if (s.absolute) {
    // Outside air is about 105 kPa at the most, and 60 on a very high mountain.
    if (zero < 60 || zero > 106) return { error: 'That does not match outside air pressure. Check that this is the right sensor.' }
  } else {
    const values = s.points.map((p) => p[1])
    if (Math.abs(zero) > (Math.max(...values) - Math.min(...values)) * 0.05) return { error: 'That is too far from zero for a small correction. Check that this is the right sensor.' }
  }
  return { sensor: { ...s, zero } }
}

/** Things to sort out before trusting a sensor. */
export function sensorProblems(s: Sensor): string[] {
  const out: string[] = []
  const name = getSource(s.source).name
  if (s.example) out.push(`${name}: these are example values. Enter the ones from your sensor's listing, or ones you measured.`)
  const [first, last] = [s.points[0], s.points.at(-1)!]
  if (first[1] === last[1]) out.push(`${name}: every voltage gives the same value.`)
  if (s.source === 'boost' && !s.absolute && curveAt(s.points, first[0]) >= 0)
    out.push('Boost: this sensor never reads below zero, so vacuum will not show. If it counts from full vacuum, turn that on.')
  return out
}

const tidy = (v: number) => Number(v.toPrecision(7))

/** The file the gauge reads. */
export function packSetup(setup: CarSetup): string {
  const inputs: object[] = setup.sensors.map((s) => ({
    chip: s.input >> 2, pin: s.input & 3, source: s.source, divider: tidy(s.divider), points: s.points.map((p) => p.map(tidy)), zero: tidy(s.zero),
    minVolts: s.minVolts, maxVolts: s.maxVolts, smoothMs: s.smoothMs, ratiometric: s.ratiometric,
    app: { preset: s.preset, unit: s.unit, absolute: s.absolute, example: s.example },
  }))
  // Correcting for the supply needs the supply measured too.
  if (usesSupply(setup)) inputs.push({ chip: SUPPLY_INPUT >> 2, pin: SUPPLY_INPUT & 3, source: 'supply', divider: tidy(FULL), points: [[0, 0], [5, 5]], zero: 0,
    minVolts: 4, maxVolts: 6, smoothMs: 50, ratiometric: false })
  return JSON.stringify({ version: 1, demo: !setup.sensors.length && setup.car === 'off', inputs, can: { mode: setup.car, signals: setup.signals } })
}

/** Whether two setups make the gauge do the same. */
export const sameSetup = (a: CarSetup, b: CarSetup): boolean => packSetup(a) === packSetup(b)

export const setupTooBig = (setup: CarSetup): boolean => new TextEncoder().encode(packSetup(setup)).length > MAX_BYTES

/** Reads a setup made here or by the firmware's own tool. Throws a message for the user. */
export function unpackSetup(text: string): CarSetup {
  let raw: any
  try { raw = JSON.parse(text) } catch { /* reported below */ }
  if (!raw || typeof raw !== 'object' || typeof raw.version !== 'number' || !Array.isArray(raw.inputs ?? [])) throw new Error('That is not a sensor setup file.')
  if (raw.version !== 1) throw new Error('That file was made by a newer Gauge Studio. Update this one first.')
  const number = (v: unknown, lo: number, hi: number) => {
    if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error('That setup file is damaged.')
    return v
  }
  const sensors = (raw.inputs ?? []).filter((i: any) => i?.source !== 'supply').map((i: any): Sensor => {
    const source = SOURCES.find((s) => s.id === i?.source)
    if (!source || !Array.isArray(i.points) || !i.points.every((p: unknown) => Array.isArray(p) && p.length === 2) || pointsError(i.points)) throw new Error('That setup file is damaged.')
    const s: Sensor = {
      source: source.id, input: number(i.chip, 0, 2) * 4 + number(i.pin, 0, 3), divider: number(i.divider, 1, 100),
      preset: getPreset(i.app?.preset)?.sources.includes(source.id) ? i.app.preset : 'own',
      unit: getUnit(source, i.app?.unit).id, points: i.points, example: i.app?.example === true,
      // The firmware's tool has no such field, but only absolute sensors rest near outside air pressure.
      absolute: source.id === 'boost' && (typeof i.app?.absolute === 'boolean' ? i.app.absolute : (i.zero ?? 0) >= 60),
      zero: number(i.zero ?? 0, -1e6, 1e6), minVolts: number(i.minVolts, -1, 100), maxVolts: number(i.maxVolts, -1, 100),
      smoothMs: number(i.smoothMs ?? 50, 0, 5000), ratiometric: i.ratiometric === true,
    }
    if (!Number.isInteger(s.input) || s.maxVolts <= s.minVolts) throw new Error('That setup file is damaged.')
    return s
  })
  for (const key of ['source', 'input'] as const)
    if (new Set(sensors.map((s: Sensor) => s[key])).size < sensors.length) throw new Error('That setup file uses the same reading or input twice.')
  const mode = raw.can?.mode ?? 'off'
  if (!['off', 'listen', 'obd'].includes(mode)) throw new Error('That setup file is damaged.')
  return { sensors, car: mode, signals: Array.isArray(raw.can?.signals) ? raw.can.signals : [] }
}

export const emptySetup = (): CarSetup => ({ sensors: [], car: 'off', signals: [] })

/** Where each reading will come from. A sensor wins over the car. */
export function whereFrom(setup: CarSetup, source: SourceId): string {
  const s = setup.sensors.find((x) => x.source === source)
  if (s) return `Sensor on ${inputName(s.input)}`
  if (setup.signals.some((x) => x.source === source) && setup.car !== 'off') return "The car's own messages"
  if (setup.car !== 'obd') return 'Nothing yet'
  if (source === 'oil_pressure') return 'Needs a sensor'
  return source === 'lambda' || source === 'fuel_pressure' ? 'OBD2, on few cars' : source === 'boost' ? 'OBD2, up to about 22 psi' : source === 'fuel_level' ? 'OBD2, on many cars' : 'OBD2, on most cars'
}
