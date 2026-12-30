import assert from 'node:assert/strict'
import test from 'node:test'
import { dotsAt, isThere, scatter, stageShow, startsError } from '../src/gauge/animation.ts'
import { faceProblem, tooNew } from '../src/gauge/face.ts'
import { ANIMATIONS } from '../src/gauge/gallery-animated.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { animatedScene, animatedUnit, parseScene, stageGap } from '../src/gauge/scene.ts'
import { getSource } from '../src/gauge/sources.ts'

const starts = [100, 130], gap = 2
const shows = [0, 1, 2].map((i) => stageShow(starts, gap, i))
const follow = (path: number[]) => {
  let on = [false, false, false]
  for (const v of path) {
    on = shows.map((s, i) => isThere(s, v, on[i]))
    assert.equal(on.filter(Boolean).length, 1, `at ${v}: ${on}`)
  }
}

test('one stage hands over to the next without both or neither, up and down', () => {
  follow([...Array.from({ length: 1000 }, (_, i) => 60 + i / 10), ...Array.from({ length: 1000 }, (_, i) => 160 - i / 10)])
  // Exactly on a start, from both sides.
  follow([99, 100, 102, 103, 100, 101, 103, 101, 100, 125, 130, 132, 133, 130, 100])
  assert.equal(isThere(shows[0], null, true), false)
})

test('a stage shows when the first reading is just above its start', { todo: 'the gauge draws none here either, until its program holds the reading instead of each part' }, () => {
  follow([101])
  follow([90, 131])
})

test('every animation is within what the gauge takes', () => {
  for (const a of ANIMATIONS) for (const unit of getSource(a.source).units) {
    const first = animatedScene(a.id)
    const scene = { ...first, animated: animatedUnit(first.animated!, unit.id) }
    const name = `${a.id} ${unit.id}`
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene, name)
    assert.equal(startsError(scene.animated.starts, stageGap(scene.animated), scene.animated.reading), null, name)
    assert.equal(faceProblem(scene), null, name)
    const { live, backdrops = [] } = buildLayout(scene)
    assert.ok(live.some((p) => p.type === 'nodata'), name)
    assert.ok(live.filter((p) => p.type === 'fill').length <= 1 && backdrops.length <= 4, name)
    assert.ok(live.reduce((n, p) => n + (p.type === 'particles' || (p.type === 'fill' && p.bubbles) ? 1 : 0), 0) <= 3, name)
    for (const art of [...backdrops.map((b) => b.art), ...live.flatMap((p) => (p.type === 'sprite' ? [p.art] : []))]) {
      assert.ok(art.frames >= 1 && art.frames <= 64 && art.colors.length >= 1 && art.colors.length <= (art.solid ? 16 : 15), name)
      assert.ok(art.w * art.scale <= 480 && art.h * art.scale <= 480, name)
      assert.ok(art.colors.flat().every((c) => /^#[0-9A-F]{6}$/i.test(c)), name)
    }
    for (const b of backdrops) assert.ok(b.art.solid && b.art.w === 480 && b.art.h === 480 && b.art.scale === 1, name)
    for (const p of live) {
      assert.ok((p.flash ?? 0) <= 2, name)
      if (p.type === 'particles') assert.ok(p.count <= 24, name)
      if (p.type === 'fill') assert.ok(p.bubbles <= 24 && p.wave <= 20, name)
    }
  }
})

test('damaged animated faces are refused, and older gauges are noticed', () => {
  const s = animatedScene('thaw')
  const bad = (patch: object) => parseScene(JSON.stringify({ ...s, animated: { ...s.animated, ...patch } }))
  assert.ok(bad({}))
  for (const p of [{ id: 'x' }, { id: 'constructor' }, { starts: [1] }, { starts: [200, 150, 210, 240] }, { reading: { ...s.animated!.reading, source: 'boost' } }]) assert.equal(bad(p), null, JSON.stringify(p))
  assert.equal(parseScene(JSON.stringify({ ...s, animated: null })), null)
  assert.match(tooNew(s, {})!, /cannot show animated faces/)
  const known = { warnStyles: ['bands'], parts: ['number', 'alert', 'nodata', 'sprite', 'fill', 'particles'], sources: ['coolant_temp', 'fuel_level'], extras: ['i4', 'show', 'backgrounds', 'flash', 'outline'] }
  assert.equal(tooNew(s, known), null)
  assert.equal(tooNew(animatedScene('tank'), known), null)
})

test('particles are the same every time, and stay in range', () => {
  for (let i = 0; i < 24; i++) for (let k = 1; k < 5; k++) assert.ok(scatter(i, k) >= 0 && scatter(i, k) < 1)
  assert.deepEqual(dotsAt('burst', 24, 12.3, 240, 240), dotsAt('burst', 24, 12.3, 240, 240))
})
