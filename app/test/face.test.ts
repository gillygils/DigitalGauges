import assert from 'node:assert/strict'
import test from 'node:test'
import { addItem, emptyFace, unlock } from '../src/gauge/edit.ts'
import { faceName, faceProblem } from '../src/gauge/face.ts'
import { defaultReading, defaultScene, type Custom, type Scene, type Style } from '../src/gauge/scene.ts'
import { SOURCES } from '../src/gauge/sources.ts'

const own = (custom: Custom): Scene => ({ ...defaultScene(), kind: 'custom', custom })

test('every ready-made scene can be sent to the gauge', () => {
  for (const s of SOURCES) for (const style of ['analog', 'digital', 'combo'] as Style[]) for (const kind of ['single', 'quad'] as const) {
    const r = defaultReading(s.id)
    const scene = { ...defaultScene(), kind, style, single: r, quad: [r, r, r, r], quadStyles: [style, style, style, style] }
    assert.equal(faceProblem(scene), null, `${s.id} ${style} ${kind}`)
    assert.equal(faceProblem(own(unlock(scene))), null)
  }
})

test('designs the gauge would refuse are explained first', () => {
  assert.match(faceProblem(own(emptyFace()))!, /no readings/)
  assert.match(faceProblem(own(addItem(emptyFace(), 'bar', 0, 'B612')))!, /would not say so/)
  let many = emptyFace()
  for (let i = 0; i < 21; i++) many = addItem(many, 'number', 0, 'B612')
  assert.match(faceProblem(own(many))!, /21 moving parts/)
  const big = addItem(emptyFace(), 'number', 0, 'Orbitron')
  assert.match(faceProblem(own({ ...big, items: big.items.map((i) => ({ ...i, size: 300 }) as never) }))!, /too large/)
})

test('names fit the gauge without splitting a letter', () => {
  assert.equal(faceName('Boost'), 'Boost')
  assert.equal(new TextEncoder().encode(faceName('é'.repeat(40))).length, 38)
  assert.equal(faceName('  '), 'Untitled')
})
