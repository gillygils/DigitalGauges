import assert from 'node:assert/strict'
import test from 'node:test'
import { addRange } from '../src/gauge/bands.ts'
import { unlock } from '../src/gauge/edit.ts'
import { dotsAt } from '../src/gauge/animation.ts'
import { faceProblem, tooNew } from '../src/gauge/face.ts'
import { NEEDLE_LOOKS, buildLayout } from '../src/gauge/layout.ts'
import { NEEDLES, SHAPES, needleArt, paintNeedle } from '../src/gauge/needles.ts'
import { defaultReading, defaultScene, parseScene, type Reading, type Scene } from '../src/gauge/scene.ts'

const dial = (patch: Partial<Reading>): Scene => ({ ...defaultScene(), style: 'analog', single: { ...defaultReading('boost'), ...patch } })
const pointer = (s: Scene) => { const p = buildLayout(s).live.find((x) => x.type === 'pointer'); assert.ok(p?.type === 'pointer'); return p }

test('every needle shape works on a dial, survives saving and unlocking', () => {
  for (const { id } of NEEDLES) for (const kind of ['single', 'quad'] as const) {
    const base = dial({ needle: id })
    const s: Scene = kind === 'single' ? base : { ...base, kind, quadStyles: ['analog', 'combo', 'digital', 'analog'], quad: base.quad.map((r) => ({ ...r, needle: id })) }
    assert.equal(faceProblem(s), null, id)
    assert.deepEqual(parseScene(JSON.stringify(s)), s, id)
    const { live } = buildLayout(s)
    const n = kind === 'single' ? 1 : 3
    assert.equal(live.filter((p) => p.type === (id === 'plain' ? 'needle' : 'pointer')).length, n, id)
    const free: Scene = { ...s, kind: 'custom', custom: unlock(s) }
    assert.deepEqual(buildLayout(free).live, live, id)
    assert.deepEqual(parseScene(JSON.stringify(free)), free, id)
  }
  assert.equal(parseScene(JSON.stringify(dial({ needle: 'coke' as never }))), null)
  assert.equal(JSON.stringify(dial({})).includes('needle'), false)
})

test('a shape turns red at the limits, and follows color ranges as far as the gauge can', () => {
  const p = pointer(dial({ needle: 'wrench', warnHigh: 25, warnLow: -10 }))
  assert.deepEqual(p.looks.map((l) => l.show), [{ from: 25, gap: 0 }, { to: -10 + 1e-5, gap: 0 }])
  const { warn, live } = defaultScene().colors.day
  assert.deepEqual([p.art.colors[0][0], p.looks[0].art.colors[0][0]], [live, warn])
  const bands = { bar: 'off' as const, needle: true, number: false, strip: false, list: [] }
  let r = { ...defaultReading('boost'), needle: 'bolt' as const, bands: { ...bands, list: [] } } as Reading
  for (let i = 0; i < 4; i++) r = { ...r, bands: addRange(r, r.bands!) ?? r.bands }
  assert.equal(pointer(dial(r)).looks.length, NEEDLE_LOOKS)
})

test('shapes draw in their own colors only, and repaint without a new drawing', () => {
  for (const { id } of SHAPES) {
    const { art, pivot } = needleArt(id, 150)
    assert.equal(needleArt(id, 150).art, art)
    assert.ok(art.w < 480 && art.h < 480 && pivot.y <= art.h && art.colors.length <= 15, id)
    const blue = paintNeedle(id, art, ['#0000FF', '#000080'])
    assert.deepEqual([blue.base, blue.colors[0]], [art, ['#0000FF', '#000080']])
    assert.equal(blue.colors.length, art.colors.length)
  }
})

test('an older gauge is told about needle shapes', () => {
  assert.match(tooNew(dial({ needle: 'bottle' }), { warnStyles: ['bands'], parts: ['needle'] })!, /plain needle/)
  assert.equal(tooNew(dial({ needle: 'bottle' }), { warnStyles: ['bands'], parts: ['needle', 'pointer'] }), null)
  assert.equal(tooNew(dial({}), {}), null)
})

test('rain and rings stay near the screen, at any time', () => {
  for (const motion of ['rain', 'ripple'] as const) for (const t of [0, 0.31, 7.77, 1234.5]) for (const d of dotsAt(motion, 48, t, 240, 240)) {
    assert.ok(d.alpha >= 0 && d.alpha <= 1 && d.r > 0 && d.r < 40, `${motion} ${JSON.stringify(d)}`)
    assert.ok(d.x > -80 && d.x < 560 && d.y > -60 && d.y < 520, `${motion} ${JSON.stringify(d)}`)
  }
})
