import assert from 'node:assert/strict'
import test from 'node:test'
import {
  OUTSIDE_AIR, PRESETS, SENSOR_SOURCES, addSensor, emptySetup, freeInputs, packSetup, pointsError, readingAt, sensorProblems, setupTooBig, toBase, toShown,
  unpackSetup, voltsFor, whereFrom, withPreset, zeroFrom, type CarSetup, type Sensor,
} from '../src/sensors/setup.ts'
import type { SourceId } from '../src/gauge/sources.ts'

const one = (source: SourceId, preset: string): Sensor => withPreset(addSensor(emptySetup(), source).sensors[0], preset)
const shown = (s: Sensor, volts: number) => toShown(s, readingAt(s, volts)!)
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`)
const all = (): CarSetup => ({ ...SENSOR_SOURCES.reduce((s, id) => addSensor(s, id), emptySetup()), car: 'obd' })

test('ready-made sensors read what their makers publish', () => {
  near(shown(one('boost', 'aem-50psia'), 0.5), -14.7, 0.01)
  near(shown(one('boost', 'aem-50psia'), 4.5), 35.3, 0.01)
  near(shown(one('boost', 'gm-3bar'), 1.59), 0, 0.1)
  near(shown(one('boost', 'gm-3bar'), 3.24), 15, 0.1)
  near(shown(one('boost', 'nxp-mpxh6400'), 1.184), 0, 0.1)
  near(shown(one('boost', 'nxp-mpxh6400'), 2.436), 15, 0.1)
  near(shown(one('lambda', 'wideband-10-20'), 2.35), 14.7, 0.001)
  near(shown(one('oil_pressure', 'common-100'), 2.5), 50, 0.001)
  near(shown(one('battery', 'battery'), 12.6), 12.6, 0.001)
})

test('a voltage outside the healthy range is no data, never a number', () => {
  for (const p of PRESETS) for (const src of p.sources) {
    const s = one(src, p.id)
    assert.equal(readingAt(s, s.minVolts - 0.01), null)
    assert.equal(readingAt(s, s.maxVolts + 0.01), null)
    assert.equal(pointsError(s.points), null)
    assert.deepEqual(sensorProblems(s), [])
  }
})

test('the engine-off voltage corrects a small offset and refuses a wrong sensor', () => {
  const boost = one('boost', 'gm-3bar')
  const r = zeroFrom(boost, 1.55)
  assert.ok('sensor' in r)
  near(shown(r.sensor, 1.55), 0, 1e-9)
  assert.ok('error' in zeroFrom(boost, 3))
  const oil = one('oil_pressure', 'common-100')
  assert.ok('sensor' in zeroFrom(oil, 0.55))
  assert.ok('error' in zeroFrom(oil, 1.5))
  assert.ok('error' in zeroFrom(oil, 0.1))
})

test('the voltage for a value is the reverse of the curve', () => {
  const points: [number, number][] = [[0.5, 0], [2, 100], [4.5, 700]]
  near(voltsFor(points, 100)!, 2, 1e-9)
  near(voltsFor(points, 400)!, 3.25, 1e-9)
  near(voltsFor(points, -10)!, 0.35, 1e-9)
  assert.equal(voltsFor([[0, 5], [5, 5]], 3), null)
})

test('points must be usable by the gauge', () => {
  assert.ok(pointsError([[1, 0]]))
  assert.ok(pointsError([[2, 0], [1, 5]]))
  assert.ok(pointsError([[1, 0], [1, 5]]))
  assert.ok(pointsError([[1, 0], [2, NaN]]))
  assert.ok(pointsError(Array.from({ length: 17 }, (_, i) => [i / 4, i])))
})

test('sensors get their own inputs, and only the battery gets the battery input', () => {
  const s = all()
  assert.equal(new Set(s.sensors.map((x) => x.input)).size, SENSOR_SOURCES.length)
  assert.equal(s.sensors.find((x) => x.source === 'battery')!.divider, 5.7)
  assert.ok(!freeInputs(emptySetup(), 'boost').some((i) => i === 4 || i === 5))
  assert.deepEqual(freeInputs(emptySetup(), 'battery'), [4])
  assert.equal(addSensor(s, 'boost'), s)
})

test('a setup survives a trip through its file', () => {
  const s = all()
  const back = unpackSetup(packSetup(s))
  assert.deepEqual(back.sensors.map(({ points: _p, zero: _z, divider: _d, ...x }) => x), s.sensors.map(({ points: _p, zero: _z, divider: _d, ...x }) => x))
  back.sensors.forEach((x, i) => near(readingAt(x, 5.5 / 2 + (i === 4 ? 9 : 0))!, readingAt(s.sensors[i], 5.5 / 2 + (i === 4 ? 9 : 0))!, 0.001))
  assert.equal(packSetup(back), packSetup(s))
  assert.ok(!setupTooBig(s))
  // The supply is measured whenever a sensor needs it.
  assert.ok(JSON.parse(packSetup(s)).inputs.some((i: { source: string }) => i.source === 'supply'))
  assert.equal(JSON.parse(packSetup(emptySetup())).demo, true)
})

test("a setup from the firmware's own tool opens", () => {
  const signals = [{ source: 'oil_pressure', id: 496, byte: 4, bytes: 2, scale: 0.05 }]
  const s = unpackSetup(JSON.stringify({ version: 1, inputs: [
    { chip: 0, pin: 0, source: 'boost', divider: 1.6667, minVolts: 0.2, maxVolts: 4.8, zero: 101, ratiometric: true, points: [[0.5, 0], [4.5, 300]] },
    { chip: 1, pin: 1, source: 'supply', divider: 1.6667, minVolts: 4, maxVolts: 6, points: [[0, 0], [5, 5]] }], can: { mode: 'listen', signals } }))
  assert.equal(s.sensors.length, 1)
  assert.equal(s.sensors[0].absolute, true)
  assert.deepEqual(s.signals, signals)
  assert.equal(whereFrom(s, 'oil_pressure'), "The car's own messages")
})

test('damaged setups are refused', () => {
  const good = JSON.parse(packSetup(addSensor(emptySetup(), 'boost')))
  const bad = (patch: object) => JSON.stringify({ ...good, inputs: [{ ...good.inputs[0], ...patch }] })
  assert.ok(unpackSetup(bad({})))
  for (const p of [{ source: 'x' }, { pin: 9 }, { pin: 0.5 }, { points: [[1, 2]] }, { points: 'no' }, { maxVolts: 0 }, { zero: 'a' }]) assert.throws(() => unpackSetup(bad(p)), /damaged/)
  for (const t of ['', 'null', '[]', '{}', '{"format":"gauge-studio-designs","version":"1"}']) assert.throws(() => unpackSetup(t), /not a sensor setup/)
  assert.throws(() => unpackSetup(JSON.stringify({ ...good, version: 2 })), /newer/)
  assert.throws(() => unpackSetup(JSON.stringify({ ...good, inputs: [good.inputs[0], good.inputs[0]] })), /twice/)
})

test('an unknown sensor is marked until its values are entered', () => {
  const s = one('boost', 'own')
  assert.ok(sensorProblems(s).some((p) => /example/.test(p)))
  assert.ok(sensorProblems({ ...s, example: false }).some((p) => /vacuum/.test(p)))
  assert.deepEqual(sensorProblems({ ...s, example: false, absolute: true, zero: OUTSIDE_AIR }), [])
  near(toShown(s, toBase(s, 12.3)), 12.3, 1e-9)
})
