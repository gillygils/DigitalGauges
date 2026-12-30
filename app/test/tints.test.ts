import assert from 'node:assert/strict'
import test from 'node:test'
import type { Shade } from '../src/gauge/animation.ts'
import { contrast, hexToRgb, luminance, readable, shadeOf } from '../src/gauge/color.ts'
import { ANIMATIONS } from '../src/gauge/gallery-animated.ts'
import { GALLERY, ownShows } from '../src/gauge/gallery.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { onGauge, sentMark } from '../src/gauge/match.ts'
import { animatedScene, defaultScene, newOutline, parseScene, type Scene } from '../src/gauge/scene.ts'
import { resolve, setTint, tintArt, tintOf } from '../src/gauge/tints.ts'
import { plainNumbers } from '../src/gauge/face.ts'

const light = (hex: string) => luminance(hexToRgb(hex))
const near = (a: string, b: string, by = 3) => hexToRgb(a).every((v, i) => Math.abs(v - hexToRgb(b)[i]) <= by)

test('shades follow the color they belong to', () => {
  assert.equal(shadeOf('#A0D8FF', '#58B4FF', '#58b4ff'), '#A0D8FF')
  assert.equal(shadeOf('#58B4FF', '#58B4FF', '#30C060'), '#30C060')
  const [dark, bright] = [shadeOf('#24506C', '#58B4FF', '#30C060'), shadeOf('#A0D8FF', '#58B4FF', '#30C060')]
  assert.ok(light(dark) < light('#30C060') && light('#30C060') < light(bright))
  const [r, g, b] = hexToRgb(dark)
  assert.ok(g > r && g > b, dark)
  // From and to gray, black and white.
  assert.ok(near(shadeOf('#808080', '#808080', '#C02020'), '#C02020'))
  const [x, y, z] = hexToRgb(shadeOf('#24506C', '#58B4FF', '#909090'))
  assert.ok(Math.max(x, y, z) - Math.min(x, y, z) < 12)
  for (const now of ['#000000', '#FFFFFF']) for (const shade of ['#000000', '#FFFFFF', '#24506C']) assert.match(shadeOf(shade, '#101014', now), /^#[0-9A-F]{6}$/)
})

test('ink turns dark or light only when it has to', () => {
  assert.equal(readable('#FFFFFF', '#203060'), '#FFFFFF')
  for (const on of ['#FFE040', '#FFFFFF', '#000000', '#808080', '#E02020']) assert.ok(contrast(light(readable('#C0C0C0', on)), light(on)) >= 4, on)
})

test('every color of every animation belongs to one that can be changed', () => {
  for (const a of ANIMATIONS) {
    const s = animatedScene(a.id)
    const { live, backdrops = [] } = buildLayout(s)
        const look = ([day, , t]: Shade) => {
      assert.ok(t, `${a.id}: ${day} cannot be changed`)
      for (const id of typeof t === 'string' ? [t] : !t ? [] : 'on' in t ? [t.on] : t) assert.ok(Object.hasOwn(a.tints, id), `${a.id}: ${id}`) }
    for (const art of [...backdrops.map((b) => b.art), ...live.flatMap((p) => (p.type === 'sprite' ? [p.art] : []))]) art.colors.forEach(look)
    // Every one changes something that can be seen.
    for (const id of Object.keys(a.tints)) {
      const changed = buildLayout({ ...s, animated: setTint(s.animated!, id, 'day', '#12FE56') })
      assert.notDeepEqual(JSON.stringify(changed), JSON.stringify(buildLayout(s)), `${a.id}: ${id} changes nothing`)
    }
  }
})

test('night follows a new day color until it gets its own', () => {
  const made = ANIMATIONS[0]
  let a = animatedScene('thaw').animated!
  assert.deepEqual(tintOf(made, a.tints, 'snow'), ['#BEE8FF', '#5A7A98'])
  a = setTint(a, 'snow', 'day', '#ffb0c0')
  const [day, night] = tintOf(made, a.tints, 'snow')
  assert.equal(day, '#FFB0C0')
  assert.ok(light(night) < light(day) && hexToRgb(night)[0] > hexToRgb(night)[2], night)
  a = setTint(a, 'snow', 'night', '#00FF00')
  assert.deepEqual(tintOf(made, a.tints, 'snow'), ['#FFB0C0', '#00FF00'])
  assert.deepEqual(resolve(made, a.tints, ['#123456', '#654321']), ['#123456', '#654321'])
  assert.equal(resolve(made, a.tints, ['#FFFFFF', '#FFFFFF', { on: 'snow' }])[0], '#101014')
})

test('a picture without changes stays the same one, and tints survive saving', () => {
  const made = ANIMATIONS[0], s = animatedScene('thaw')
  const art = buildLayout(s).backdrops![0].art
  assert.equal(tintArt(made, {}, art), art)
  assert.equal(tintArt(made, { snow: { day: '#112233' } }, art), art)
  assert.equal(tintArt(made, { sky: { day: '#112233' } }, art).base, art)
  const saved = { ...s, animated: setTint(s.animated!, 'sky', 'day', '#112233') }
  assert.deepEqual(parseScene(JSON.stringify(saved)), saved)
  assert.deepEqual(parseScene(JSON.stringify({ ...s, animated: { ...s.animated, tints: undefined } })), s)
  assert.equal(parseScene(JSON.stringify({ ...s, animated: { ...s.animated, tints: { sky: { day: 'red' } } } })), null)
})

test('an outline goes around the numbers, or the words too', () => {
  const edged = (s: Scene) => { const { statics, live } = buildLayout(s); return [statics.filter((p) => 'outline' in p && p.outline).map((p) => ('id' in p ? p.id : '')), live.filter((p) => p.outline).map((p) => p.type)] }
  const s: Scene = { ...defaultScene(), outline: newOutline(defaultScene().colors) }
  const [numbers] = edged({ ...s, style: 'analog' }), [, live] = edged(s)
  assert.ok(numbers.length > 5 && numbers.every((id) => /^(label|min|max) /.test(id)), String(numbers))
  assert.deepEqual(live, ['number'])
  const [all, more] = edged({ ...s, style: 'analog', outline: { ...s.outline!, on: 'all' } })
  assert.ok(all.length > numbers.length && more.includes('alert') && more.includes('nodata'))
  assert.deepEqual(edged(defaultScene()), [[], []])
  assert.deepEqual(parseScene(JSON.stringify(s)), s)
  assert.equal(parseScene(JSON.stringify({ ...s, outline: { ...s.outline, width: 50 } })), null)
  assert.deepEqual([plainNumbers(s, {}), plainNumbers(s, { extras: ['outline'] }), plainNumbers(defaultScene(), {})], [true, false, false])
})

test('faces sent before there were outlines and animations do not have to be sent again', () => {
  const scene = GALLERY[0].faces[0].build(ownShows(GALLERY[0].faces[0]))
  const { animated: _a, outline: _o, ...before } = scene
  const gauge = { faces: [{ slot: 0, name: 'A' }], current: 0 }
  const now = { id: '1', name: 'A', scene: parseScene(JSON.stringify(before))! }
  assert.equal(onGauge(now, gauge, { A: sentMark({ ...now, scene: before as Scene }) }).state, 'ready')
})
