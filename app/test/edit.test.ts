import assert from 'node:assert/strict'
import test from 'node:test'
import { addItem, addReading, copyItem, emptyFace, handleAt, itemBox, itemNames, partsAt, placementProblems, removeReading, reorder, resize, sizeOf, snapMove, unlock } from '../src/gauge/edit.ts'
import { FONTS } from '../src/gauge/fonts.ts'
import { LIMITS, type ItemType } from '../src/gauge/items.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { BARS, defaultReading, defaultScene, editReading, parseScene, withUnit, type Custom, type Scene, type Style } from '../src/gauge/scene.ts'
import { SOURCES } from '../src/gauge/sources.ts'

const own = (custom: Custom): Scene => ({ ...defaultScene(), kind: 'custom', custom })
const problems = (f: Custom) => placementProblems(f, buildLayout(own(f)))
const TYPES: ItemType[] = ['dial', 'bar', 'number', 'words', 'alert', 'line']
const everyScene = SOURCES.flatMap((src) => src.units.flatMap((u) => (['analog', 'digital', 'combo'] as Style[]).flatMap((style) =>
  BARS.flatMap((bar) => FONTS.flatMap((font) => (['single', 'quad'] as const).map((kind): Scene => {
    const r = { ...withUnit(defaultReading(src.id), u.id), bar: bar.id, font: font.id }
    return { ...defaultScene(), kind, style, single: r, quad: [r, r, r, r], quadStyles: [style, style, style, style] }
  }))))))

test('unlocking a ready-made scene keeps every part where it was, and saves', () => {
  for (const s of everyScene) {
    const custom: Scene = { ...s, kind: 'custom', custom: unlock(s) }
    assert.deepEqual(buildLayout(custom), buildLayout(s))
    assert.deepEqual(parseScene(JSON.stringify(custom)), custom)
  }
})

test('an unlocked scene has no placement problems of its own', () => {
  const found = everyScene.flatMap((s) => problems(unlock(s)).map((p) => `${s.kind} ${s.single.source} ${s.single.unit} ${s.style} ${s.single.bar} ${s.single.font}: ${p}`))
  assert.deepEqual([...new Set(found)], [])
})

test('designs saved before free placement still open', () => {
  const s = parseScene(JSON.stringify({ ...defaultScene(), custom: undefined }))
  assert.equal(s?.custom, null)
})

test('damaged parts are refused', () => {
  const good = addItem(emptyFace(), 'number', 0, 'Oxanium')
  const bad = (patch: object) => parseScene(JSON.stringify(own({ ...good, items: [{ ...good.items[0], ...patch } as never] })))
  assert.ok(bad({}))
  for (const patch of [{ type: 'clock' }, { type: 'constructor' }, { reading: 1 }, { x: 900 }, { size: null }, { font: 'Arial' }, { own: { day: 'red' } }]) assert.equal(bad(patch), null, JSON.stringify(patch))
  assert.equal(parseScene(JSON.stringify({ ...defaultScene(), kind: 'custom' })), null)
  assert.equal(parseScene(JSON.stringify(own({ ...good, items: [good.items[0], good.items[0]] }))), null)
})

test('every part can be added, copied, and resized to both limits', () => {
  let f = emptyFace()
  for (const t of TYPES) { f = addItem(f, t, 0, 'B612'); f = copyItem(f, f.items.at(-1)!.id) }
  assert.equal(new Set(f.items.map((i) => i.id)).size, 12)
  assert.equal(new Set(itemNames(f).map((n) => n.name)).size, 12)
  for (const size of [0, 9999]) f = { ...f, items: f.items.map((it) => resize(it, size)) }
  assert.ok(parseScene(JSON.stringify(own(f))))
  buildLayout(own(f))
  for (const it of f.items) for (const v of handleAt(it, itemBox(it, f.readings, f.items))) assert.ok(v >= 0 && v <= 480)
})

test('resizing a dial one step at a time keeps its proportions', () => {
  let d = addItem(emptyFace(), 'dial', 0, 'B612').items[0]
  for (let i = 0; i < 45; i++) d = resize(d, sizeOf(d) - 2)
  assert.ok(d.type === 'dial' && d.r === 90 && Math.abs(d.labelSize - 14) < 1 && Math.abs(d.needle - 75) < 1)
})

test('touch finds the small part first, then what is under it', () => {
  const f = unlock({ ...defaultScene(), kind: 'single' })
  const type = (id?: number) => f.items.find((i) => i.id === id)?.type
  assert.equal(type(partsAt(240, 334, f, 10)[0]), 'number')
  assert.equal(type(partsAt(240, 20, f, 10)[0]), 'dial')
  assert.equal(type(partsAt(240, 240, f, 10)[0]), 'dial')
  assert.deepEqual(partsAt(100, 240, { ...f, items: f.items.filter((i) => i.type !== 'dial') }, 10), [])
  // Bars are only hit where they are, not all the way around.
  const q = unlock({ ...defaultScene(), kind: 'quad' })
  const [hit] = partsAt(75, 75, q, 4)
  assert.equal(q.items.find((i) => i.id === hit)?.reading, 0)
})

test('moving snaps to the middle and stays on the screen', () => {
  const f = addItem(emptyFace(), 'number', 0, 'B612')
  assert.deepEqual(snapMove(f.items[0], 243, 100, f.items, 6), { x: 240, y: 100, lineX: 240, lineY: null })
  assert.deepEqual(snapMove(f.items[0], -50, 700, f.items, 6), { x: 0, y: 480, lineX: null, lineY: null })
})

test('removing a reading keeps the other parts on their own readings', () => {
  let f = addReading(addReading(emptyFace()))
  assert.equal(new Set(f.readings.map((r) => r.source)).size, 3)
  for (const i of [0, 1, 2]) f = addItem(f, 'number', i, 'B612')
  f = addItem(f, 'line', 1, 'B612')
  const names = f.readings.map((r) => r.source)
  f = removeReading(f, 1)
  assert.deepEqual(f.items.filter((i) => i.type === 'number').map((i) => f.readings[i.reading].source), [names[0], names[2]])
  assert.ok(f.items.some((i) => i.type === 'line'))
  assert.ok(parseScene(JSON.stringify(own(f))))
})

test('names and units follow the reading, and rpm is never mislabeled', () => {
  let s = own(addItem(addItem(emptyFace(), 'words', 0, 'B612'), 'number', 0, 'B612'))
  const words = () => buildLayout(s).statics.flatMap((p) => (p.type === 'text' ? [p.text] : []))
  assert.deepEqual(words(), ['BOOST PSI'])
  s = editReading(s, 0, () => defaultReading('rpm'))
  assert.deepEqual(words(), ['RPM'])
  s = own({ ...s.custom!, items: s.custom!.items.map((i) => (i.type === 'words' ? { ...i, show: 'unit' } : i)) })
  assert.deepEqual(words(), ['RPM']) // The number shows 6000, so "x1000" would be wrong.
})

test('placement problems are reported', () => {
  assert.match(problems(emptyFace())[0], /empty/)
  const bar = addItem(emptyFace(), 'bar', 0, 'B612')
  assert.ok(problems(bar).some((p) => /sensor fails/.test(p)))
  assert.ok(problems(bar).some((p) => /color alone/.test(p)))
  const two = addItem(addItem(emptyFace(), 'number', 0, 'B612'), 'words', 0, 'B612')
  const at = (y: number) => ({ ...two, items: two.items.map((i) => ({ ...i, y })) })
  assert.ok(problems(at(240)).some((p) => /overlaps/.test(p)))
  assert.ok(problems(at(5)).some((p) => /past the edge/.test(p)))
  assert.equal(reorder(two, two.items[0].id, 1).items[1].id, two.items[0].id)
  assert.equal(reorder(two, two.items[0].id, -1), two)
  assert.ok(LIMITS.x[1] === 480)
})
