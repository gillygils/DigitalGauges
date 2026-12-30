import assert from 'node:assert/strict'
import test from 'node:test'
import { dotsAt, hold, isThere, scatter, stageShow, startsError } from '../src/gauge/animation.ts'
import { faceProblem, tooNew } from '../src/gauge/face.ts'
import { ANIMATIONS } from '../src/gauge/gallery-animated.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { animatedScene, animatedUnit, parseScene, stageGap } from '../src/gauge/scene.ts'
import { getSource } from '../src/gauge/sources.ts'

const starts = [100, 130], gap = 2
const shows = [0, 1, 2].map((i) => stageShow(starts, gap, i))
const thereAt = (held: number | null) => shows.map((s) => isThere(s, held)).indexOf(true)
/** The stage after each reading, with exactly one there every time. */
const follow = (path: number[]) => {
  let held: number | null = null
  return path.map((v) => {
    held = hold(held, v, gap)
    assert.equal(shows.filter((s) => isThere(s, held)).length, 1, `at ${v}`)
    return thereAt(held)
  })
}

test('exactly one stage is there, from any start and after any jump', () => {
  follow([...Array.from({ length: 1000 }, (_, i) => 60 + i / 10), ...Array.from({ length: 1000 }, (_, i) => 160 - i / 10)])
  for (let a = 95; a < 136; a += 0.5) for (let b = 95; b < 136; b += 0.5) follow([a, b, a])
  assert.deepEqual(follow([99, 101.9, 102, 100, 99.9, 101]), [0, 0, 1, 1, 0, 0])
  assert.deepEqual([...follow([101]), ...follow([90, 131])], [1, 0, 1])
  assert.deepEqual([hold(120, null, gap), isThere(shows[0], null)], [null, false])
})

test('a sign behind the number is never on it', () => {
  // The number gets its next digit at 99.5, and the sign must have moved by then.
  let held: number | null = null
  for (const v of [90, 99.4, 99.5]) held = hold(held, v, gap)
  assert.ok(held! >= 99.5 - gap)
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
      assert.ok(art.colors.every((c) => c.slice(0, 2).every((x) => /^#[0-9A-F]{6}$/i.test(x as string))), name)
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
  const known = { version: '1.4.1', warnStyles: ['bands'], parts: ['number', 'alert', 'nodata', 'sprite', 'fill', 'particles'], sources: ['coolant_temp', 'fuel_level'], extras: ['i4', 'show', 'backgrounds', 'flash', 'outline'] }
  assert.equal(tooNew(s, known), null)
  assert.equal(tooNew(animatedScene('tank'), known), null)
  assert.match(tooNew(s, { ...known, version: '1.4.0' })!, /1\.4\.1/)
})

test('particles are the same every time, and stay in range', () => {
  for (let i = 0; i < 24; i++) for (let k = 1; k < 5; k++) assert.ok(scatter(i, k) >= 0 && scatter(i, k) < 1)
  assert.deepEqual(dotsAt('burst', 24, 12.3, 240, 240), dotsAt('burst', 24, 12.3, 240, 240))
})

test('no part is left with a backwards range, wherever the stages begin', () => {
  const s = animatedScene('tank')
  for (let start = 1; start < 100; start++) {
    const { live, backdrops = [] } = buildLayout({ ...s, animated: { ...s.animated!, starts: [start] } })
    for (const { show } of [...live, ...backdrops]) assert.ok(!show || (show.from ?? -Infinity) < (show.to ?? Infinity), `${start}`)
  }
})

test('a picture that depends on the unit is made once for each', () => {
  const thaw = ANIMATIONS.find((a) => a.id === 'thaw')!, build = thaw.build
  const units: string[] = []
  try {
    thaw.build = (t) => [{ type: 'sprite', x: 0, y: 0, art: t.picture('dial', () => { units.push(t.unit); return { w: 2, h: 2, frames: 1, scale: 1, colors: [['#000000', '#000000']], draw: () => {} } }) }]
    const s = animatedScene('thaw'), c = { ...s, animated: animatedUnit(s.animated!, 'c') }
    for (const scene of [s, c, s, c]) buildLayout(scene)
    assert.deepEqual(units, ['f', 'c'])
  } finally { thaw.build = build }
})

test('an animated face has one background for day and night, because two do not fit', () => {
  for (const a of ANIMATIONS) assert.equal(a.colors.day.face, a.colors.night.face, a.id)
})
