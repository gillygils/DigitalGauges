import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_NAME, cleanName, fileName, packDesigns, uniqueName, unpackDesigns } from '../src/gauge/design.ts'
import { unlock } from '../src/gauge/edit.ts'
import { defaultScene } from '../src/gauge/scene.ts'
import { firstDesign, newId, readDesign, readDesigns, removeDesign, setCurrent, writeDesign } from '../src/ui/store.ts'

const fakeStore = (room = Infinity) => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k) }, key: (i: number) => [...m.keys()][i] ?? null,
    setItem: (k: string, v: string) => { if (v.length > room) throw new Error('full'); m.set(k, v) },
    get length() { return m.size },
  }
}

test('designs survive a trip through a file, with picture and parts', () => {
  const s = { ...defaultScene(), image: 'data:image/jpeg;base64,AAAA' }
  const designs = [{ name: 'Race día', scene: { ...s, kind: 'custom' as const, custom: unlock(s) } }, { name: 'Plain', scene: s }]
  assert.deepEqual(unpackDesigns(packDesigns(designs)), { designs, skipped: 0 })
})

test('other, newer and damaged files are refused with a reason', () => {
  const file = JSON.parse(packDesigns([{ name: 'A', scene: defaultScene() }]))
  for (const t of ['', 'null', '[]', 'hello', '{"designs":[]}']) assert.throws(() => unpackDesigns(t), /not a Gauge Studio/)
  assert.throws(() => unpackDesigns(JSON.stringify({ ...file, version: 2 })), /newer/)
  assert.throws(() => unpackDesigns(JSON.stringify({ ...file, designs: [null, {}] })), /damaged/)
  assert.equal(unpackDesigns(JSON.stringify({ ...file, designs: [...file.designs, { name: 'B', scene: {  } }] })).skipped, 1)
})

test('names stay short, unique and safe for files', () => {
  assert.equal(cleanName('  a \n b '), 'a b')
  assert.equal(cleanName(7), 'Untitled')
  assert.equal(uniqueName('Boost', ['boost', 'Boost 2']), 'Boost 3')
  const long = 'x'.repeat(MAX_NAME)
  assert.equal(uniqueName(long, [long]).length, MAX_NAME)
  assert.equal(fileName('a/b: "c"?'), 'a-b- -c--.dgproj')
  assert.equal(fileName('...'), 'design.dgproj')
})

test('the design from before there were several is kept', () => {
  const store = fakeStore()
  store.setItem('gauge-studio.scene', JSON.stringify({ ...defaultScene(), kind: 'quad' }))
  const d = firstDesign(store)
  assert.equal(d.scene.kind, 'quad')
  writeDesign(store, d)
  assert.equal(firstDesign(store).id, d.id)
})

test('designs are listed newest first, and the open one is remembered', () => {
  const store = fakeStore()
  const [a, b] = ['A', 'B'].map((name) => ({ id: newId(), name, scene: defaultScene() }))
  writeDesign(store, a); writeDesign(store, b)
  store.setItem('gauge-studio.design.broken', '{')
  assert.deepEqual(readDesigns(store).map((d) => d.name), ['B', 'A'])
  setCurrent(store, a.id)
  assert.equal(firstDesign(store).name, 'A')
  removeDesign(store, a.id)
  assert.equal(readDesign(store, a.id), null)
  assert.equal(firstDesign(store).name, 'B')
  assert.equal(store.getItem('gauge-studio.design.broken'), '{') // Unreadable entries are never erased.
})

test('a full browser is reported, not ignored', () => {
  assert.equal(writeDesign(fakeStore(10), { id: 'a', name: 'A', scene: defaultScene() }), false)
})
