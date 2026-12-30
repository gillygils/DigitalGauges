import assert from 'node:assert/strict'
import test from 'node:test'
import type { CustomReading } from '../src/gauge/custom.ts'
import { placementProblems, unlock } from '../src/gauge/edit.ts'
import { faceProblem } from '../src/gauge/face.ts'
import { GALLERY, galleryName, ownOf, ownShows } from '../src/gauge/gallery.ts'
import { SIZE, buildLayout } from '../src/gauge/layout.ts'
import { textWidth } from '../src/gauge/fonts.ts'
import { onGauge, sentMark } from '../src/gauge/match.ts'
import { choose, fill, isOriginal, type Picks } from '../src/gauge/picks.ts'
import { activeReadings, defaultScene, parseScene } from '../src/gauge/scene.ts'
import { SOURCES, type Shows } from '../src/gauge/sources.ts'

const long: CustomReading = { id: 'x_long', name: 'Transmission temperature', unit: 'DEGREESF', min: -500, max: 20000, decimals: 1, warnHigh: 18000, warnLow: 0 }
const any: Shows[] = [...SOURCES.map((s) => ({ source: s.id })), { source: long.id, custom: long }]

test('every gallery face opens, fits and can be sent, with every reading in every place', () => {
  const found = new Set<string>()
  for (const c of GALLERY) for (const f of c.faces) for (const [i] of f.places.length ? f.places.entries() : [[0]]) for (const s of f.places.length ? any : any.slice(0, 1)) {
    const shows = f.places.length ? fill(ownOf(f), choose(ownOf(f), [], i, s)) : []
    const scene = f.build(shows), name = `${c.id} ${f.id} ${i} ${s.source}`
    assert.deepEqual(activeReadings(scene).map((r) => r.source).slice(0, shows.length), shows.map((x) => x.source), name)
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene, name)
    assert.equal(faceProblem(scene), null, name)
    if (scene.kind === 'animated') continue // Its parts are placed by the animation.
    const face = unlock(scene)
    const layout = buildLayout({ ...scene, kind: 'custom', custom: face })
    for (const p of placementProblems(face, layout)) found.add(`${name}: ${p}`)
    for (const p of layout.statics) if (p.type === 'text' && textWidth(p.text, p.size, p.font) > SIZE * 0.8) found.add(`${name}: "${p.text}" is too wide`)
  }
  assert.deepEqual([...found], [])
})

test('choices stay, never show twice, and swap', () => {
  const own = ['speed', 'rpm', 'boost'] as const
  const ids = (p: Picks, o: readonly (typeof own)[number][] = own) => fill([...o], p).map((s) => s.source)
  let p: Picks = []
  assert.deepEqual(ids(p), ['speed', 'rpm', 'boost'])
  p = choose([...own], p, 1, { source: 'battery' })
  assert.deepEqual(ids(p), ['speed', 'battery', 'boost'])
  p = choose([...own], p, 0, { source: 'boost' })
  assert.deepEqual(ids(p), ['boost', 'battery', 'speed'])
  assert.equal(isOriginal([...own], fill([...own], p)), false)
  // On a face with fewer places, a later choice waits, unless it is chosen there.
  assert.deepEqual(ids(p, ['rpm']), ['boost'])
  p = choose(['rpm'], p, 0, { source: 'speed' })
  assert.deepEqual(ids(p), ['speed', 'battery', 'boost'])
  // A face's own reading gives way to a choice in another place.
  assert.deepEqual(ids([{ source: 'rpm' }], ['speed', 'rpm']), ['rpm', 'speed'])
  for (const a of SOURCES) for (const b of SOURCES) {
    const s = ids(choose([...own], choose([...own], [], 0, { source: a.id }), 2, { source: b.id }))
    assert.equal(new Set(s).size, 3, `${a.id} ${b.id}: ${s}`)
    assert.equal(s[2], b.id)
  }
})

test('gallery names are clear', () => {
  const name = (id: string, face: number, ...shows: Shows['source'][]) => {
    const c = GALLERY.find((x) => x.id === id)!, f = c.faces[face]
    return galleryName(c, f, shows.length ? shows.map((source) => ({ source, custom: source === long.id ? long : undefined })) : ownShows(f))
  }
  assert.equal(name('classic', 0), 'Boost Black')
  assert.equal(name('digital', 0, 'lambda'), 'AFR Solid')
  assert.equal(name('digital', 0, 'oil_temp'), 'Oil temp Solid')
  assert.equal(name('digital', 0, long.id), 'Transmission temperature Solid')
  assert.equal(name('tach', 0), 'Tach and Speed Arc')
  assert.equal(name('tach', 0, 'boost', 'lambda'), 'Boost and AFR Arc')
  assert.equal(name('pair', 0), 'Boost and AFR')
  assert.equal(name('pair', 0, 'rpm', 'battery'), 'RPM and Battery')
  assert.equal(name('four', 0, 'rpm', 'battery', 'boost', 'lambda'), 'Four Readings Digital')
  assert.equal(name('character', 0, 'oil_pressure'), 'Oil Meter')
  assert.equal(name('engine', 0, 'rpm', 'battery'), 'Twin Needle')
  for (const c of GALLERY) assert.equal(new Set(c.faces.map((f) => f.id)).size, c.faces.length)
})

test('the app knows what the gauge already has', () => {
  const d = { id: 'a', name: 'Boost', scene: defaultScene() }
  const info = { current: 2, faces: [{ slot: 1, name: 'Other' }, { slot: 2, name: 'Boost' }] }
  const sent = { Boost: sentMark(d) }
  assert.deepEqual(onGauge(d, null, sent), { state: 'none' })
  assert.deepEqual(onGauge(d, info, sent), { state: 'ready', slot: 2, showing: true })
  assert.deepEqual(onGauge(d, { ...info, current: 1 }, sent), { state: 'ready', slot: 2, showing: false })
  assert.equal(onGauge({ ...d, scene: { ...d.scene, imageDim: 10 } }, info, sent).state, 'old')
  assert.equal(onGauge(d, info, {}).state, 'old') // Sent from another device, so it may differ.
  assert.equal(onGauge({ ...d, id: 'b' }, info, sent).state, 'none')
  assert.equal(onGauge({ ...d, name: 'constructor' }, info, {}).state, 'none')
})
