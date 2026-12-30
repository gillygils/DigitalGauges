import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_CLIPS, MAX_FPS, busy, clipArt, clipOk, followOf, makeClip, rangeOf, showOf, type Clip } from '../src/gauge/clips.ts'
import { faceProblem, tooNew } from '../src/gauge/face.ts'
import { readGif } from '../src/gauge/gif.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import type { Pixels } from '../src/gauge/ownneedle.ts'
import { defaultReading, defaultScene, parseScene, withUnit, type Scene } from '../src/gauge/scene.ts'

type Rgba = [number, number, number, number]
const frame = (w: number, h: number, at: (x: number, y: number) => Rgba): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) data.set(at(i % w, Math.floor(i / w)), i * 4)
  return { data, w, h }
}
const flat = (w: number, h: number, v: number) => frame(w, h, () => [v, v, v, 255])
const clip = (patch: Partial<Clip> = {}, frames = [0, 1, 2].map((f) => frame(21, 10, (x) => (x === f * 5 ? [230, 40, 40, 255] : [0, 0, 0, 0])))): Clip =>
  ({ ...makeClip(frames, 2, false), id: 1, x: 240, y: 240, fps: 10, plays: 'always', reading: 0, source: 'boost', unit: 'psi', from: null, to: null, ...patch })
const withClips = (...clips: Clip[]): Scene => ({ ...defaultScene(), clips })

test('a GIF gives its frames, their times and what is see-through', () => {
  const bytes = Uint8Array.from(atob('R0lGODlhDAAKAIEAAAAAAOZaHiigWgAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQJCgAAACwAAAAADAAKAAAIIwABCBxIsKDBgwgBBFiIcKHDgw4ZGowYoKHEhAkFaNzIUWNAACH5BAkUAAAALAAAAAAMAAoAgQAAAOZaHiigWgAAAAgjAAEIHEiwoMGDCAcGWIhwocODDhkajBigocSEBwVo3MhRY0AAIfkECQUAAAAsAAAAAAwACgCBAAAA5loeKKBaAAAACCIAAQgcSLCgwYMIDQZYiHChw4MOGSqM2FBiQoICMmrcmDEgADs='), (c) => c.charCodeAt(0))
  const delays: number[] = [], clear: number[] = []
  readGif(bytes, (f) => {
    assert.deepEqual([f.w, f.h], [12, 10])
    delays.push(f.delay)
    clear.push(f.data.filter((_, i) => i % 4 === 3).filter((a) => !a).length)
    assert.deepEqual([...f.data.slice(-4)], [40, 160, 90, 255])
  })
  assert.deepEqual(delays, [0.1, 0.2, 0.05])
  assert.ok(clear.every((n) => n > 60 && n < 110), String(clear))
  assert.throws(() => readGif(new Uint8Array([1, 2, 3, 4]), () => {}))
  let n = 0
  readGif(bytes, () => { n++; return false })
  assert.equal(n, 1)
})

test('pixels come back as they went in, see-through ones too', () => {
  const c = clip()
  assert.deepEqual([c.colors, c.solid, c.frames], [['#E62828'], false, 3])
  const px = clipArt(c).ready!()
  for (let f = 0; f < 3; f++) for (let x = 0; x < 21; x++) assert.equal(px[f * 210 + 63 + x], x === f * 5 ? 1 : 0)
  const many = makeClip([0, 1].map((f) => frame(40, 40, (x, y) => [x * 6, y * 6, f * 200, 255])), 1, true)
  assert.ok(many.colors.length === 16 && Math.max(...clipArt({ ...clip(), ...many }).ready!()) === 15)
  // Damaged data is an empty picture, and never a crash.
  assert.ok(clipArt({ ...c, data: 'AAAA' }).ready!().every((v) => v === 0))
})

test('fast flashing is slowed down, and quiet or small pictures are not', () => {
  const fps = (values: number[], size = 60, scale: 1 | 2 | 4 = 4) => makeClip(values.map((v) => flat(size, size, v)), scale, true).most
  assert.equal(fps([0, 255]), MAX_FPS) // a quarter of the screen at most, and this is less
  assert.equal(fps([0, 255], 120), 6)
  assert.equal(fps([0, 255, 0, 255], 120), 6)
  assert.equal(fps([0, 0, 0, 255, 255, 255], 120), MAX_FPS)
  assert.equal(fps([100, 120, 100, 120], 120), MAX_FPS)
  assert.equal(fps([255], 120), MAX_FPS)
  // Slow fades are not flashes, however far they go.
  assert.equal(fps(Array.from({ length: 40 }, (_, i) => 127 + 127 * Math.sin((i / 40) * Math.PI * 2)), 120), MAX_FPS)
  assert.ok(busy(clip()) < 0.01 && busy({ ...clip(), ...makeClip([flat(120, 120, 0), flat(120, 120, 255)], 4, true) }) === 1)
})

test('it plays in its range, in any unit, and neighbors never overlap', () => {
  const psi = defaultReading('boost'), kpa = withUnit(psi, 'kpa')
  const c = clip({ plays: 'range', from: 10, to: 20 })
  assert.deepEqual([showOf(c, psi)!.from, showOf(c, psi)!.to], [10, 20])
  assert.ok(Math.abs(rangeOf(c, kpa)!.from! - 68.95) < 0.1)
  assert.equal(showOf(c, defaultReading('rpm')), undefined)
  assert.equal(showOf(clip({ from: 10 }), psi), undefined)
  assert.deepEqual(followOf(clip({ plays: 'follow', from: 0, to: 15 }), psi), { from: 0, to: 15 })
  assert.deepEqual(followOf(clip({ plays: 'follow' }), psi), { from: psi.min, to: psi.max })
  assert.equal(followOf({ ...clip({ plays: 'follow' }), frames: 1 }, psi), undefined)
})

test('faces with animations save, and damaged ones are refused', () => {
  const s = withClips(clip(), clip({ id: 2, plays: 'range', from: 5 }))
  assert.deepEqual(parseScene(JSON.stringify(s)), s)
  assert.deepEqual(parseScene(JSON.stringify({ ...s, clips: undefined }))!.clips, [])
  assert.equal(faceProblem(s), null)
  assert.equal(buildLayout(s).clips!.length, 2)
  assert.equal(buildLayout({ ...s, outline: { on: 'all', width: 5, day: '#000000', night: '#000000' } }).clips!.length, 2)
  for (const bad of [{ frames: 64 }, { w: 300 }, { colors: [] }, { data: 'x y' }, { fps: 0 }, { fps: 16 }, { most: 3 }, { from: 5, to: 5 }, { plays: 'never' }, { x: -1 }, { reading: 9 }, { scale: 3 }])
    assert.equal(clipOk({ ...clip(), ...bad } as Clip), false, JSON.stringify(bad))
  assert.equal(parseScene(JSON.stringify(withClips(clip(), clip()))), null)
  assert.equal(parseScene(JSON.stringify(withClips(...Array.from({ length: MAX_CLIPS + 1 }, (_, id) => clip({ id }))))), null)
})

test('an older gauge is told about own animations', () => {
  const s = withClips(clip())
  assert.match(tooNew(s, { version: '1.2.0', warnStyles: ['bands'] })!, /1\.5\.0/)
  assert.equal(tooNew(s, { version: '1.5.0', warnStyles: ['bands'], parts: ['sprite'] }), null)
})
