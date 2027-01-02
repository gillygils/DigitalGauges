import assert from 'node:assert/strict'
import test from 'node:test'
import { gaugeName } from '../src/link/link.ts'
import { addSensor, emptySetup, packSetup, unpackSetup, whereFrom, withKlineOf } from '../src/sensors/setup.ts'
import { firstSetup, meet, readOwned, writeOwned } from '../src/link/owned.ts'

test('each gauge is recognized again, also after its firmware is updated', () => {
  const a = meet([], {}, 'Gauge-AB12')
  assert.deepEqual([a.isNew, a.list[0].name], [true, 'Gauge-AB12'])
  const named = a.list.map((g) => ({ ...g, name: 'Boost', face: 'f1' }))
  const again = meet(named, {}, 'Gauge-AB12')
  assert.deepEqual([again.isNew, again.list.length, again.list[0].name], [false, 1, 'Boost'])
  // New firmware brings an id. Its default name must not replace the one the user chose.
  const updated = meet(named, { id: 'A0B1C2D3AB12', name: 'Gauge-AB12' }, 'Gauge-AB12')
  assert.deepEqual([updated.isNew, updated.list[0].id, updated.list[0].name, updated.list[0].face], [false, 'A0B1C2D3AB12', 'Boost', 'f1'])
  // Renamed from another phone.
  assert.equal(meet(updated.list, { id: 'A0B1C2D3AB12', name: 'Track' }, 'bt-x').list[0].name, 'Track')
  assert.equal(meet(updated.list, { id: 'FFFFFFFFFFFF', name: 'Gauge-FFFF' }, 'Gauge-FFFF').list.length, 2)
})

test('two gauges on the same cable are not mixed up once they have ids', () => {
  const one = meet([], {}, 'usb')
  assert.equal(meet(one.list, { id: 'A', name: 'x' }, 'usb').list.length, 2)
})

test('names fit the gauge, and damaged lists are ignored', () => {
  assert.equal(gaugeName('  Left\n boost  '), 'Left boost')
  assert.equal(new TextEncoder().encode(gaugeName('é'.repeat(20))).length, 24)
  assert.equal(gaugeName(' \t '), '')
  assert.deepEqual(readOwned('{'), [])
  assert.deepEqual(readOwned('[null,{"id":1},{"id":"a","key":"a","name":"A","sent":[]}]'), [{ id: 'a', key: 'a', name: 'A', face: null, sent: {}, setup: null }])
})

test('each gauge keeps its own sensors', () => {
  const boost = addSensor(emptySetup(), 'boost'), oil = addSensor(emptySetup(), 'oil_pressure')
  const list = [meet([], { id: 'A' }, 'a').list[0], meet([], { id: 'B' }, 'b').list[0]].map((g, i) => ({ ...g, setup: i ? oil : boost }))
  const back = readOwned(writeOwned(list))
  assert.deepEqual(back.map((g) => g.setup!.sensors[0].source), ['boost', 'oil_pressure'])
  assert.equal(meet(back, { id: 'B' }, 'b').list[1].setup!.sensors[0].source, 'oil_pressure')
})

test('the setup from before goes to the first gauge, and later ones start from their own', () => {
  const before = addSensor(emptySetup(), 'lambda'), onGauge = packSetup(addSensor(emptySetup(), 'boost'))
  assert.equal(firstSetup(onGauge, before).sensors[0].source, 'lambda')
  assert.equal(firstSetup(onGauge, null).sensors[0].source, 'boost')
  assert.equal(firstSetup(onGauge, emptySetup()).sensors[0].source, 'boost')
  assert.deepEqual(firstSetup(null, null), emptySetup())
})

test('K-line, which only the firmware\'s tool sets up, survives saving sensors', () => {
  const kline = { mode: 'vw', address: 23, values: [{ source: 'fuel_level', group: 2, field: 2, scale: 1.818182, offset: 0 }] }
  const onGauge = JSON.stringify({ version: 1, demo: false, inputs: [], can: { mode: 'off', signals: [] }, kline })
  const back = unpackSetup(onGauge)
  assert.equal(whereFrom(back, 'fuel_level'), 'K-line')
  assert.equal(whereFrom(back, 'rpm'), 'Nothing yet')
  assert.deepEqual(JSON.parse(packSetup(back)).kline, kline)
  assert.equal(JSON.parse(packSetup(back)).demo, false)
  // The app had a setup for this gauge from before K-line.
  const mine = withKlineOf(addSensor(emptySetup(), 'boost'), onGauge)
  assert.deepEqual([mine.sensors.length, JSON.parse(packSetup(mine)).kline], [1, kline])
  assert.equal(packSetup(readOwned(writeOwned([{ ...meet([], { id: 'A' }, 'a').list[0], setup: mine }]))[0].setup!), packSetup(mine))
  // Switched off in the tool, it goes off here. A gauge that says nothing about it changes nothing.
  assert.equal(JSON.parse(packSetup(withKlineOf(mine, JSON.stringify({ version: 1, kline: { mode: 'off' } })))).kline.mode, 'off')
  assert.equal(withKlineOf(mine, packSetup(emptySetup())), mine)
  assert.equal(withKlineOf(mine, null), mine)
  assert.ok(!('kline' in JSON.parse(packSetup(emptySetup()))))
})
