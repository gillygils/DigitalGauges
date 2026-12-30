// Places that are known for some cars. From opendbc's vw_pq.dbc
// (github.com/commaai/opendbc, MIT license, see licenses/opendbc.txt), which is
// for later cars of the same family. Always checked against the dash.
import type { UsualId } from '../gauge/sources.ts'
import type { Place } from './setup.ts'

export interface Known {
  source: UsualId
  place: Place
  /** Into the base unit. */
  scale: number
  offset: number
  /** The number is in liters, so the size of the tank is needed. */
  liters?: boolean
  /** Higher numbers mean there is no reading. */
  max: number
}
export interface KnownCar { id: string; name: string; tank: number; places: Known[] }

const at = (id: number, byte: number, bytes: number, shift: number, bits: number): Place => ({ id, extended: false, byte, bytes, shift, bits, little: true, signed: false })

export const CARS: KnownCar[] = [{
  id: 'vw', name: 'VW, Audi, Seat or Skoda, about 2000 to 2010', tank: 55,
  places: [
    { source: 'fuel_level', place: at(0x320, 2, 1, 0, 7), scale: 1, offset: 0, liters: true, max: 100 },
    { source: 'rpm', place: at(0x280, 2, 2, 0, 16), scale: 0.25, offset: 0, max: 9000 },
    { source: 'speed', place: at(0x320, 3, 2, 1, 15), scale: 0.01, offset: 0, max: 320 },
    { source: 'speed', place: at(0x1a0, 2, 2, 1, 15), scale: 0.01, offset: 0, max: 320 },
    { source: 'coolant_temp', place: at(0x420, 4, 1, 0, 8), scale: 0.75, offset: -48, max: 142 },
    { source: 'coolant_temp', place: at(0x288, 1, 1, 0, 8), scale: 0.75, offset: -48, max: 142 },
    { source: 'oil_temp', place: at(0x420, 3, 1, 0, 8), scale: 1, offset: -60, max: 190 },
  ],
}]
