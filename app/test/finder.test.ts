import assert from 'node:assert/strict'
import test from 'node:test'
import { PretendCar, type Dash } from '../src/demo/car.ts'
import { SOURCES } from '../src/gauge/sources.ts'
import { CARS } from '../src/sensors/cars.ts'
import { Listener, bytesOf, find, numberAt, valueNow, type Kind, type Moment } from '../src/sensors/finder.ts'
import { emptySetup, messageError, messageValue, needsBits, packSetup, putMessage, unpackSetup, whereFrom, type Place } from '../src/sensors/setup.ts'

/** Always the same made-up numbers for a seed. */
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }

function drive(seed: number) {
  const car = new PretendCar(dice(seed)), ear = new Listener(), last = new Map<string, string>()
  const run = (steps: number) => { for (let i = 0; i < steps; i++) for (const [k, d] of car.step()) if (last.get(k) !== d) { last.set(k, d); ear.line(`@MSG ${k.slice(0, -1)} ${k.at(-1)} ${d} ${i}`) } }
  run(10)
  /** What the dash shows is rounded, as a person would read it. */
  const moment = (dash: Partial<Dash>, reads: number): Moment => {
    Object.assign(car.dash, dash)
    run(12)
    ear.start(0)
    run(45)
    return ear.stop(reads)
  }
  return { car, ear, run, moment }
}
const spot = (f: { place: Place }) => `${f.place.id.toString(16)}/${f.place.byte}`

test('it finds each reading in a noisy car, with what a person reads off the dash', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const first = (kind: Kind, moments: Moment[]) => find(kind, moments)[0]
    let d = drive(seed)
    let f = first('zero', [d.moment({ rpm: 820 }, 800), d.moment({ rpm: 2480 }, 2500), d.moment({ rpm: 820 }, 800)])
    assert.deepEqual([spot(f), f.scale, f.offset, f.place.little], ['280/2', 0.25, 0, true], `rpm ${seed}`)
    Object.assign(d.car.dash, { rpm: 4000 })
    d.run(3)
    assert.ok(Math.abs(valueNow(f, d.ear)! - 4000) < 40)

    d = drive(seed)
    // A speedometer shows a little too much.
    f = first('zero', [d.moment({ speed: 0 }, 0), d.moment({ speed: 47, rpm: 2100 }, 49), d.moment({ speed: 78, rpm: 2600 }, 81)])
    assert.ok(['320/3', '1a0/2', '4a0/0', '4a0/2', '4a0/4', '4a0/6'].includes(spot(f)), `speed ${seed} ${spot(f)}`)
    assert.ok(Math.abs(f.gave[2] - 78) < 5, `speed ${seed} ${f.gave}`)

    d = drive(seed)
    const cold = find('temperature', [d.moment({ coolant: 21 }, 22), d.moment({ coolant: 90 }, 90)])
    assert.ok(cold.slice(0, 2).some((c) => ['288/1', '420/4'].includes(spot(c)) && c.scale === 0.75 && c.offset === -48), `coolant ${seed} ${cold.map(spot)}`)

    d = drive(seed)
    // A quarter full, then filled up. Half an hour and a clock go by.
    const before = d.moment({ fuel: 14 }, 25)
    d.run(300)
    const fuel = find('level', [before, d.moment({ fuel: 55 }, 100)])
    assert.ok(fuel.some((c) => spot(c) === '320/2' && Math.abs(c.gave[1] - 100) < 4), `fuel ${seed} ${fuel.map(spot)}`)

    d = drive(seed)
    const lights = find('switch', [d.moment({ lights: false }, 0), d.moment({ lights: true }, 1), d.moment({ lights: false }, 0), d.moment({ lights: true }, 1)])
    // The switch itself, or the dimmed dash lights that go with it.
    assert.ok(lights.length && lights.every((f) => ['5d0/1', '420/6', '470/2'].includes(spot(f))), `lights ${seed} ${lights.map(spot)}`)
  }
})

test('without a difference, or in a silent car, it finds nothing', () => {
  const d = drive(3)
  assert.deepEqual(find('zero', [d.moment({}, 800), d.moment({}, 800)]), [])
  assert.deepEqual(find('zero', [{ value: 0, at: 0, heard: {} }, { value: 1, at: 1, heard: {} }]), [])
  // Nothing really changed, whatever was typed.
  for (const f of find('zero', [d.moment({}, 800), d.moment({}, 2500), d.moment({}, 800)])) assert.ok(f.sure < 0.6, `${spot(f)} ${f.sure}`)
})

test('it only listens to whole messages', () => {
  const ear = new Listener()
  for (const line of ['@MSG 280 s 0011 3', '@MSG 1ABCDEF0 l 0A 1', '@MSG 280 x 00', '@MSG zz s 00', '@LIVE {}', '@MSG 281 s 001', '@MSG 282 s  4']) ear.line(line)
  assert.deepEqual([...ear.now], [['280s', '0011'], ['1ABCDEF0l', '0A'], ['282s', '']])
})

test('numbers of a few bits come out as in the gauge', () => {
  const p = (patch: Partial<Place>): Place => ({ id: 1, extended: false, byte: 0, bytes: 1, shift: 0, bits: 8, little: false, signed: false, ...patch })
  const data = bytesOf('9F34A1FF')
  assert.equal(numberAt(p({ bits: 7 }), data), 0x1f)
  assert.equal(numberAt(p({ shift: 4, bits: 4, signed: true }), data), -7)
  assert.equal(numberAt(p({ bytes: 2, bits: 15, shift: 1, little: true }), data), 0x349f >> 1)
  assert.equal(numberAt(p({ byte: 3, bytes: 2, bits: 16 }), data), null)
  const m = { ...p({ bytes: 2, bits: 12, shift: 4 }), source: 'rpm' as const, scale: 2, offset: 1, timeoutMs: 1000, example: false }
  assert.equal(messageValue(m, data), (0x9f34 >> 4) * 2 + 1)
  assert.match(messageError({ ...m, shift: 6 })!, /bits/)
})

test('what was found is saved for the gauge, and comes back', () => {
  const place: Place = { id: 0x320, extended: false, byte: 2, bytes: 1, shift: 0, bits: 7, little: true, signed: false }
  const s = putMessage(emptySetup(), { source: 'fuel_level' }, place, 100 / 55, 0)
  assert.deepEqual([s.car, needsBits(s), whereFrom(s, 'fuel_level')], ['listen', true, "The car's own messages"])
  const [signal] = JSON.parse(packSetup(s)).can.signals
  assert.deepEqual([signal.source, signal.id, signal.bits, signal.shift, signal.scale], ['fuel_level', 800, 7, 0, 1.818182])
  assert.deepEqual(unpackSetup(packSetup(s)).messages, [{ ...s.messages[0], scale: 1.818182 }])
  // Finding it again replaces it, and a car that is asked over OBD2 is still asked.
  const again = putMessage({ ...s, car: 'obd' }, { source: 'fuel_level' }, { ...place, bits: 8 }, 2, 0)
  assert.deepEqual([again.messages.length, again.car, needsBits(again)], [1, 'obd', false])
})

test('the known places fit the gauge and the readings', () => {
  for (const c of CARS) for (const k of c.places) {
    assert.ok(SOURCES.some((s) => s.id === k.source))
    assert.equal(messageError({ ...k.place, source: k.source, scale: k.scale, offset: k.offset, timeoutMs: 1000, example: false }), null)
  }
})
