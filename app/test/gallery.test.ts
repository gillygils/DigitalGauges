import assert from 'node:assert/strict'
import test from 'node:test'
import { placementProblems, unlock } from '../src/gauge/edit.ts'
import { faceProblem } from '../src/gauge/face.ts'
import { GALLERY, galleryName } from '../src/gauge/gallery.ts'
import { IDEAS } from '../src/gauge/custom.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { onGauge, sentMark } from '../src/gauge/match.ts'
import { defaultScene, parseScene } from '../src/gauge/scene.ts'
import { SOURCES } from '../src/gauge/sources.ts'

test('every gallery face opens, fits and can be sent, for every reading', () => {
  const found: string[] = []
  for (const c of GALLERY) for (const f of c.faces) for (const s of c.anyReading ? SOURCES : SOURCES.slice(0, 1)) {
    const scene = f.build(s.id), name = `${c.id} ${f.id} ${s.id}`
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene, name)
    assert.equal(faceProblem(scene), null, name)
    if (scene.kind === 'animated') continue // Its parts are placed by the animation.
    const face = unlock(scene)
    for (const p of placementProblems(face, buildLayout({ ...scene, kind: 'custom', custom: face }))) found.push(`${name}: ${p}`)
  }
  assert.deepEqual(found, [])
})

test('gallery names are clear', () => {
  const by = (id: string) => GALLERY.find((c) => c.id === id)!
  assert.equal(galleryName(by('classic'), by('classic').faces[0], { source: 'boost' }), 'Boost Black')
  assert.equal(galleryName(by('digital'), by('digital').faces[0], { source: 'lambda' }), 'AFR Solid')
  assert.equal(galleryName(by('tach'), by('tach').faces[0], { source: 'boost' }), 'Tach and Speed Arc')
  assert.equal(galleryName(by('pair'), by('pair').faces[0], { source: 'boost' }), 'Boost and AFR')
  assert.equal(galleryName(by('character'), by('character').faces[0], { source: 'oil_pressure' }), 'Oil Meter')
  assert.equal(galleryName(by('engine'), by('engine').faces[0], { source: 'boost' }), 'Twin Needle')
  assert.equal(galleryName(by('classic'), by('classic').faces[0], { source: 'oil_temp' }), 'Oil temp Black')
  assert.equal(galleryName(by('classic'), by('classic').faces[0], { source: 'x_a', custom: { ...IDEAS[0], id: 'x_a' } }), 'Transmission temp Black')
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
