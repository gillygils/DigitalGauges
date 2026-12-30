import assert from 'node:assert/strict'
import test from 'node:test'
import { OLD_PROGRAM, PretendGauge } from '../src/demo/pretend.ts'
import { crc32 } from '../src/gauge/crc.ts'
import { IDEAS, MAX_CUSTOM, customError, mergeCustom, newCustomId, readCustom, type CustomReading } from '../src/gauge/custom.ts'
import { packDesigns, unpackDesigns } from '../src/gauge/design.ts'
import { customIn, defaultReading, defaultScene, limitError, parseScene, rangeError, replaceCustom, type Scene } from '../src/gauge/scene.ts'
import { SOURCES, niceStep, sourceOf } from '../src/gauge/sources.ts'
import { GaugeLink, LockedError } from '../src/link/link.ts'
import { tooOldFor } from '../src/link/version.ts'
import {
  addMessage, addSensor, customOn, emptySetup, messageError, messageValue, packSetup, readingAt, removeSource, replaceInSetup, setObd, setupReadings, setupTooBig, unpackSetup, whereFrom,
  type Message,
} from '../src/sensors/setup.ts'

const trans: CustomReading = { id: 'x_trans1', name: 'Trans temp', unit: '°F', min: 100, max: 300, decimals: 0, warnHigh: 240, warnLow: null }
const gear: CustomReading = { id: 'x_gear', name: 'Gear', unit: '', min: 0, max: 8, decimals: 0, warnHigh: null, warnLow: null }
const sceneWith = (c: CustomReading): Scene => ({ ...defaultScene(), single: defaultReading(c.id, c) })

test('a reading of your own makes a working gauge', () => {
  for (const [min, max] of [[0, 100], [100, 300], [0, 2000], [-40, 7], [0, 0.03], [-99999, 99999], [0, 1], [13, 14.4]]) {
    const r = defaultReading('x_a', { ...trans, id: 'x_a', min, max, warnHigh: null })
    assert.equal(rangeError(r) ?? limitError(r), null, `${min} to ${max}`)
    const steps = (max - min) / niceStep(min, max)
    assert.ok(steps >= 4 && steps <= 10.01, `${min} to ${max} has ${steps} steps`)
  }
  for (const c of IDEAS) assert.equal(customError(c), null)
  assert.equal(sourceOf({ source: 'x_trans1', custom: trans }).label, 'TRANS TEMP')
})

test('settings that cannot work are explained', () => {
  for (const [patch, says] of [[{ name: ' ' }, /name/], [{ max: 100 }, /above/], [{ max: 1e6 }, /range/], [{ warnHigh: 400 }, /between/], [{ warnLow: 250 }, /below/], [{ min: NaN }, /number/]] as const)
    assert.match(customError({ ...trans, ...patch })!, says)
  assert.equal(readCustom({ ...trans, id: 'boost' }), null)
  assert.equal(readCustom({ ...trans, decimals: 5 }), null)
  assert.equal(readCustom(null), null)
  // Setups are compared as text, so the order of the parts counts.
  assert.equal(JSON.stringify(readCustom(IDEAS[0], trans.id)), JSON.stringify({ ...trans, ...IDEAS[0] }))
  assert.match(newCustomId(), /^x_[a-z0-9]{8}$/)
})

test('faces carry their own readings to another device', () => {
  const { designs } = unpackDesigns(packDesigns([{ name: 'A', scene: sceneWith(trans) }]))
  assert.deepEqual(customIn(designs[0].scene), [trans])
  assert.deepEqual(mergeCustom([gear], [trans, trans, gear]), [gear, trans])
  const broken = (patch: object) => parseScene(JSON.stringify({ ...sceneWith(trans), single: { ...defaultReading(trans.id, trans), ...patch } }))
  assert.ok(broken({}))
  assert.equal(broken({ custom: undefined }), null)
  assert.equal(broken({ source: 'x_NO' }), null)
  assert.equal(broken({ source: 'nothing', custom: undefined }), null)
})

test('a new name stays the same reading, and a new unit never shows under the old one', () => {
  const named = replaceCustom(sceneWith(trans), trans, { ...trans, name: 'Gearbox' })
  assert.deepEqual([named.single.source, named.single.label, named.single.max], ['x_trans1', 'GEARBOX', 300])
  const inC = { ...trans, id: 'x_new' as const, unit: '°C', min: 40, max: 150, warnHigh: 115 }
  const other = replaceCustom(sceneWith(trans), trans, inC)
  assert.deepEqual([other.single.source, other.single.max, other.single.warnHigh], ['x_new', 150, 115])
  assert.ok(parseScene(JSON.stringify(other)))
  const plain = defaultScene()
  assert.equal(replaceCustom(plain, trans, inC), plain)
  const setup = replaceInSetup(addMessage(addSensor(emptySetup(), trans.id, trans), gear), trans, inC)
  assert.deepEqual([setup.sensors[0].source, setup.sensors[0].example, setup.messages[0].source], ['x_new', true, 'x_gear'])
  assert.deepEqual(setup.sensors[0].points, [[0.5, 40], [4.5, 150]])
})

test('a sensor or a car message gives it a value, and the setup keeps it', () => {
  let s = addMessage(addSensor(emptySetup(), trans.id, trans), gear)
  assert.equal(s.sensors[0].input, 8, 'spare input C0 comes first')
  assert.equal(readingAt(s.sensors[0], 2.5), 200)
  assert.equal(s.car, 'listen')
  assert.deepEqual([whereFrom(s, trans.id), whereFrom(s, gear.id), whereFrom(setObd(emptySetup(), true), gear.id)], ['Sensor on C0', "The car's own messages", 'Nothing yet'])
  const back = unpackSetup(packSetup(s))
  assert.deepEqual(customOn(back), [trans, gear])
  assert.equal(packSetup(back), packSetup(s))
  // The same one cannot come from two places.
  assert.equal(addMessage(s, trans), s)
  s = setObd(setObd(s, true), false)
  assert.equal(s.car, 'listen')
  assert.equal(removeSource(s, gear.id).car, 'off')
  // One the firmware's tool made has no name.
  const raw = JSON.parse(packSetup(back))
  delete raw.inputs[0].app
  assert.equal(unpackSetup(JSON.stringify(raw)).sensors[0].custom!.name, 'TRANS1')
  raw.can.signals.push(raw.can.signals[0])
  assert.throws(() => unpackSetup(JSON.stringify(raw)), /twice/)
})

test('a gauge takes only so many', () => {
  let s = emptySetup()
  for (let i = 0; i <= MAX_CUSTOM; i++) s = addMessage(s, { ...gear, id: `x_r${i}` })
  assert.equal(s.messages.length, MAX_CUSTOM)
  assert.ok(!setupTooBig(s))
})

test('a value is picked out of a message like the gauge does it', () => {
  const m: Message = { ...addMessage(emptySetup(), gear).messages[0], byte: 2, bytes: 2, bits: 16, signed: true, scale: 0.5, offset: 10 }
  // The same message and answers as in firmware/test/car_test.cpp.
  const data = [0, 0, 0xff, 0x38, 0x10, 0x27, 0, 0]
  assert.equal(messageValue(m, data), -90)
  assert.equal(messageValue({ ...m, byte: 4, little: true, signed: false, scale: 0.05, offset: 0 }, data), 500.05 - 0.05)
  assert.equal(messageValue({ ...m, byte: 0, bytes: 4, bits: 32, signed: false, scale: 1, offset: 0 }, [0xff, 0xff, 0xff, 0xff]), 4294967295)
  assert.equal(messageValue(m, [1, 2, 3]), null)
  assert.match(messageError({ ...m, byte: 7 })!, /8 bytes/)
  assert.match(messageError({ ...m, id: 0x800 })!, /7FF/)
  assert.equal(messageError({ ...m, id: 0x800, extended: true }), null)
})

test('an older gauge program is explained before anything is sent', () => {
  assert.match(tooOldFor(OLD_PROGRAM, [{ source: trans.id, custom: trans }])!, /"Trans temp".*1\.4\.0.*has 1\.2\.0/)
  assert.match(tooOldFor({}, [{ source: 'fuel_level' }])!, /1\.3\.0.*older than 1\.1\.0/)
  assert.equal(tooOldFor({}, SOURCES.slice(0, 8).map((s) => ({ source: s.id }))), null)
  assert.equal(tooOldFor({ version: '1.3.0', sources: ['fuel_level'], extras: ['i4'] }, [{ source: 'fuel_level' }]), null)
  const tool = unpackSetup(JSON.stringify({ version: 1, can: { mode: 'listen', signals: [{ source: 'oil_temp', id: 1, byte: 0, bytes: 1, scale: 1 }] } }))
  assert.match(tooOldFor(OLD_PROGRAM, setupReadings(tool))!, /Oil temperature/)
})

test('the pretend gauge takes them, and refuses them with an older program', async () => {
  const face = (source: string) => {
    const layout = new TextEncoder().encode(JSON.stringify({ name: source, channels: { r0: { source } } }))
    const file = new Uint8Array(32 + layout.length)
    file.set(new TextEncoder().encode('DGF1'))
    file.set(layout, 32)
    const head = new DataView(file.buffer)
    head.setUint32(16, 32, true)
    head.setUint32(20, layout.length, true)
    head.setUint32(12, crc32(file.subarray(32)), true)
    return file
  }
  const setup = packSetup(addSensor(emptySetup(), trans.id, trans))
  for (const old of [false, true]) {
    const g = Object.assign(new PretendGauge('A1B2C3D41A2B', 'Gauge-1A2B'), { speed: 1e9 }, old ? { program: OLD_PROGRAM } : {})
    const link = new GaugeLink(g.connect())
    await assert.rejects(link.hello(1), LockedError)
    await new Promise((r) => setTimeout(r, 30))
    await link.unlock(g.code!)
    const info = await link.hello(1)
    assert.equal(!!tooOldFor(info, [{ source: trans.id, custom: trans }]), old)
    if (old) {
      await assert.rejects(link.sendFace(face(trans.id), info, () => {}), /unknown source/)
      await assert.rejects(link.sendSetup(setup, () => {}), /unknown source/)
      await link.sendFace(face('boost'), info, () => {})
    } else {
      await link.sendFace(face(trans.id), info, () => {})
      await link.sendSetup(setup, () => {})
      assert.equal(await link.readSetup(), setup)
    }
  }
})
