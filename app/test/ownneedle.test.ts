import assert from 'node:assert/strict'
import test from 'node:test'
import { hexToRgb } from '../src/gauge/color.ts'
import { unlock } from '../src/gauge/edit.ts'
import { faceProblem, tooNew } from '../src/gauge/face.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { MAX_SIDE, clearBackground, hasClear, makePicture, ownNeedle, pictureOk, trim, type Pixels } from '../src/gauge/ownneedle.ts'
import { defaultScene, parseScene, type Scene } from '../src/gauge/scene.ts'

/** A red bar with a white spot inside it, on white. */
const photo = (w = 60, h = 90): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 10; y < h - 10; y++) for (let x = 20; x < 40; x++) if (!(y > 40 && y < 50 && x > 26 && x < 34)) data.set([200, 20 + (x % 3), 20, 255], (y * w + x) * 4)
  return { data, w, h }
}

test('the background goes, and white inside the picture stays', () => {
  const px = photo()
  assert.equal(hasClear(px), false)
  const cut = trim(clearBackground(px))!
  assert.deepEqual([cut.w, cut.h, hasClear(cut)], [20, 70, false])
  const at = (35 * 20 + 10) * 4
  assert.deepEqual([...cut.data.slice(at, at + 4)], [255, 255, 255, 255])
  assert.equal(trim(clearBackground({ data: new Uint8ClampedArray(400).fill(255), w: 10, h: 10 })), null)
})

test('a picture keeps at most 15 colors, close to its own', () => {
  const w = 64, h = 64, data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) data.set([(i % w) * 4, Math.floor(i / w) * 4, 128, 255], i * 4)
  const many = makePicture({ data, w, h })
  assert.ok(many.colors.length <= 15 && many.colors.length > 8 && pictureOk(many))
  const two = makePicture(trim(clearBackground(photo()))!)
  assert.ok(two.colors.some((c) => c === '#FFFFFF') && two.colors.some((c) => hexToRgb(c)[0] > 190 && hexToRgb(c)[1] < 30), String(two.colors))
  assert.ok(pictureOk(makePicture({ data: new Uint8ClampedArray([1, 2, 3, 255]), w: 1, h: 1 })))
})

test('a face with an own needle saves, unlocks, fits and warns an older gauge', () => {
  const base = defaultScene(), needlePicture = makePicture(trim(clearBackground(photo()))!)
  const s: Scene = { ...base, style: 'analog', needlePicture, single: { ...base.single, needle: 'own' } }
  assert.deepEqual(parseScene(JSON.stringify(s)), s)
  assert.equal(faceProblem(s), null)
  const p = buildLayout(s).live[0]
  assert.ok(p.type === 'pointer' && p.looks.length === 0)
  assert.deepEqual(buildLayout({ ...s, kind: 'custom', custom: unlock(s) }).live, buildLayout(s).live)
  assert.match(tooNew(s, { warnStyles: ['bands'] })!, /1\.5\.0/)
  // Without its picture the plain needle shows.
  assert.equal(buildLayout({ ...s, needlePicture: null }).live[0].type, 'needle')
  for (const bad of [{ w: 0 }, { w: MAX_SIDE + 1 }, { colors: ['red'] }, { pixels: 'AAAA' }, { y: 0 }, { size: 500 }, { x: null }])
    assert.equal(parseScene(JSON.stringify({ ...s, needlePicture: { ...needlePicture, ...bad } })), null, JSON.stringify(bad))
})

test('the tip reaches as far as asked, unless the gauge would get slow', () => {
  const p = { ...makePicture(trim(clearBackground(photo()))!), y: 0.75 }
  const { art, pivot } = ownNeedle(p, 180)
  assert.ok(Math.abs(pivot.y - 180) <= 1 && pivot.x === Math.round(art.w / 2))
  assert.equal(ownNeedle(p, 180).art, art)
  const square = makePicture({ data: new Uint8ClampedArray(200 * 200 * 4).fill(255), w: 200, h: 200 })
  for (const y of [0.3, 0.8, 1]) { const { art } = ownNeedle({ ...square, y, size: 120 }, 240); assert.ok(art.w * art.h <= 51000 && art.h <= 470, `${art.w}x${art.h}`) }
})
