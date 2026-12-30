// The readings a gauge can show. Ids and base units are the draft contract with
// the firmware (see PLAN.md). shown = base * scale + offset.

export type SourceId =
  | 'speed' | 'rpm' | 'coolant_temp' | 'boost'
  | 'lambda' | 'fuel_pressure' | 'oil_pressure' | 'battery' | 'fuel_level'

export interface Unit {
  id: string
  label: string
  scale: number
  offset: number
  decimals: number
  min: number
  max: number
  step: number
  /** Dial labels are divided by this, so 6000 rpm reads as 6. */
  divideLabels?: number
}

export interface Source {
  id: SourceId
  name: string
  label: string
  units: Unit[]
  /** Example limits in the first unit. Real limits depend on the engine. */
  warnHigh: number | null
  warnLow: number | null
}

const psi = (min: number, max: number, step: number, decimals = 0): Unit =>
  ({ id: 'psi', label: 'PSI', scale: 0.145038, offset: 0, decimals, min, max, step })
const bar = (min: number, max: number, step: number): Unit =>
  ({ id: 'bar', label: 'BAR', scale: 0.01, offset: 0, decimals: 2, min, max, step })
const kpa = (min: number, max: number, step: number): Unit =>
  ({ id: 'kpa', label: 'kPa', scale: 1, offset: 0, decimals: 0, min, max, step })

export const SOURCES: Source[] = [
  { id: 'boost', name: 'Boost', label: 'BOOST', warnHigh: 22, warnLow: null,
    units: [psi(-15, 30, 5, 1), bar(-1, 2, 0.5), kpa(-100, 200, 50)] },
  { id: 'rpm', name: 'Engine RPM', label: 'RPM', warnHigh: 6500, warnLow: null,
    units: [{ id: 'rpm', label: 'x1000', scale: 1, offset: 0, decimals: 0, min: 0, max: 8000, step: 1000, divideLabels: 1000 }] },
  { id: 'speed', name: 'Speed', label: 'SPEED', warnHigh: null, warnLow: null,
    units: [
      { id: 'mph', label: 'MPH', scale: 0.621371, offset: 0, decimals: 0, min: 0, max: 160, step: 20 },
      { id: 'kmh', label: 'km/h', scale: 1, offset: 0, decimals: 0, min: 0, max: 260, step: 20 },
    ] },
  { id: 'oil_pressure', name: 'Oil pressure', label: 'OIL', warnHigh: 90, warnLow: 15,
    units: [psi(0, 100, 20), bar(0, 7, 1), kpa(0, 700, 100)] },
  { id: 'fuel_pressure', name: 'Fuel pressure', label: 'FUEL', warnHigh: null, warnLow: 35,
    units: [psi(0, 100, 20), bar(0, 7, 1), kpa(0, 700, 100)] },
  { id: 'lambda', name: 'Air/fuel ratio', label: 'AFR', warnHigh: 16, warnLow: null,
    units: [
      { id: 'afr', label: 'GAS', scale: 14.7, offset: 0, decimals: 1, min: 10, max: 20, step: 2 },
      { id: 'lambda', label: 'LAMBDA', scale: 1, offset: 0, decimals: 2, min: 0.7, max: 1.3, step: 0.1 },
    ] },
  { id: 'coolant_temp', name: 'Coolant temperature', label: 'WATER', warnHigh: 230, warnLow: null,
    units: [
      { id: 'f', label: '°F', scale: 1.8, offset: 32, decimals: 0, min: 120, max: 280, step: 20 },
      { id: 'c', label: '°C', scale: 1, offset: 0, decimals: 0, min: 40, max: 140, step: 20 },
    ] },
  { id: 'battery', name: 'Battery voltage', label: 'BATTERY', warnHigh: 15, warnLow: 11.8,
    units: [{ id: 'v', label: 'VOLTS', scale: 1, offset: 0, decimals: 1, min: 8, max: 16, step: 1 }] },
  // "TANK", because fuel pressure is already called "FUEL" on a gauge.
  { id: 'fuel_level', name: 'Fuel level', label: 'TANK', warnHigh: null, warnLow: 20,
    units: [{ id: 'percent', label: '%', scale: 1, offset: 0, decimals: 0, min: 0, max: 100, step: 20 }] },
]

export const getSource = (id: SourceId): Source => SOURCES.find((s) => s.id === id)!
/** A reading's name in the middle of a sentence. */
export const nameInText = (s: Source): string => s.name.toLowerCase().replace('rpm', 'RPM')

export const getUnit = (source: Source, id: string): Unit =>
  source.units.find((u) => u.id === id) ?? source.units[0]

export const roundTo = (v: number, decimals: number): number => Number(v.toFixed(decimals))

/** Converts a shown value from one unit to another of the same source. */
export const convert = (v: number, from: Unit, to: Unit): number =>
  roundTo(((v - from.offset) / from.scale) * to.scale + to.offset, to.decimals)
