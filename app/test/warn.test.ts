import assert from 'node:assert/strict'
import test from 'node:test'
import { addRange, exampleBands, MAX_RANGES, rangeAt, rangeNotes } from '../src/gauge/bands.ts'
import { plainBars, tooNew } from '../src/gauge/face.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { defaultReading, defaultScene, parseScene, withUnit, type Reading, type Scene } from '../src/gauge/scene.ts'

const digital = (look: Partial<Reading>): Scene => ({ ...defaultScene(), style: 'digital', single: { ...defaultReading('boost'), ...look } })
const arc = (s: Scene) => buildLayout(s).live.find((p) => p.type === 'arc')

test('new bars warn past the limit, and saved faces keep their look', () => {
  const now = digital({})
  assert.equal(now.single.warnBar, 'past')
  const old = parseScene(JSON.stringify({ ...now, single: { ...now.single, warnBar: undefined } }))
  assert.equal(old?.single.warnBar, 'whole')
  assert.equal(parseScene(JSON.stringify(digital({ warnBar: 'blink' as never }))), null)
})

test('a marker is never split', () => {
  assert.equal(arc(digital({}))?.warn, 'past')
  assert.equal(arc(digital({ bar: 'marker' }))?.warn, 'whole')
  assert.equal(arc(digital({ bar: 'marker', warnBar: 'fade' }))?.warn, 'fade')
})

const afr = (): Reading => ({ ...defaultReading('lambda'), bands: exampleBands(defaultReading('lambda')) })

test('an older gauge is noticed only when it matters', () => {
  const v11 = { warnStyles: ['whole', 'past', 'fade'] }, v12 = { warnStyles: [...v11.warnStyles, 'bands'] }
  assert.deepEqual([plainBars(digital({}), {}), plainBars(digital({}), v11), plainBars(digital({ warnBar: 'whole' }), {}), plainBars(defaultScene(), {})], [true, false, false, false])
  assert.equal(plainBars(digital(afr()), v11), true)
  const many = { ...afr(), bands: addRange(afr(), afr().bands!) }
  assert.match(tooNew(digital(many), v11)!, /more color ranges/)
  assert.equal(tooNew(digital(many), v12), null)
  assert.match(tooNew(digital(defaultReading('fuel_level')), v12)!, /does not know fuel level/)
})

test('color ranges save, convert, and reach past the ends of the scale', () => {
  const r = afr()
  const s = digital(r)
  assert.deepEqual(parseScene(JSON.stringify(s)), s)
  assert.deepEqual([9, 13.5, 13.6, 16, 25].map((v) => rangeAt(r.bands!.list, v, r)), [0, 0, 1, 1, 2])
  assert.equal(rangeAt(r.bands!.list, null, r), null)
  assert.equal(withUnit(r, 'lambda').bands!.list[0].to, 0.918)
  const bad = (bands: object) => parseScene(JSON.stringify(digital({ ...r, bands: { ...r.bands!, ...bands } as never })))
  for (const b of [{ bar: 'x' }, { list: [{ ...r.bands!.list[0], to: 1 }] }, { needle: 1 }, { list: Array(MAX_RANGES + 1).fill(r.bands!.list[0]) }]) assert.equal(bad(b), null)
})

test('gaps and overlaps are explained', () => {
  const r = afr()
  assert.deepEqual(rangeNotes(r), [])
  const at = (from: number) => ({ ...r, bands: { ...r.bands!, list: r.bands!.list.map((x, i) => (i === 1 ? { ...x, from } : x)) } })
  assert.match(rangeNotes(at(14))[0], /13.5 to 14 has no range/)
  assert.match(rangeNotes(at(12))[0], /both cover 12 to 13.5/)
})

test('a number can keep its color, and saved faces are unchanged', () => {
  const number = (look: Partial<Reading>) => buildLayout(digital({ ...afr(), ...look })).live.find((p) => p.type === 'number')!
  assert.ok(number({}).ranges && !number({}).fixed)
  assert.ok(!number({ fixedNumber: true }).ranges && number({ fixedNumber: true }).fixed)
  const old = parseScene(JSON.stringify(digital({ fixedNumber: undefined as never })))
  assert.equal(old?.single.fixedNumber, false)
})

test('each part uses the ranges only where chosen', () => {
  const parts = (b: object) => buildLayout(digital({ ...afr(), bands: { ...afr().bands!, ...b } }))
  const bar = (b: object) => parts(b).live.find((p) => p.type === 'arc')!
  assert.deepEqual([bar({}).warn, bar({ bar: 'fade' }).warn, bar({ bar: 'off' }).warn], ['bands', 'fade', 'past'])
  assert.equal(bar({ bar: 'off' }).ranges, undefined)
  const strips = (b: object) => parts(b).statics.filter((p) => p.type === 'arc' && p.own).length
  assert.deepEqual([strips({}), strips({ strip: false })], [3, 0])
  assert.equal(parts({ number: false }).live.find((p) => p.type === 'number')!.ranges, undefined)
})
