import assert from 'node:assert/strict'
import test from 'node:test'
import { needsWarnStyles } from '../src/gauge/face.ts'
import { buildLayout } from '../src/gauge/layout.ts'
import { defaultReading, defaultScene, parseScene, type Reading, type Scene } from '../src/gauge/scene.ts'

const digital = (look: Partial<Reading>): Scene => ({ ...defaultScene(), style: 'digital', single: { ...defaultReading('boost'), ...look } })
const arc = (s: Scene) => buildLayout(s).live.find((p) => p.type === 'arc')

test('new bars warn past the limit, and saved faces keep their look', () => {
  const now = digital({})
  assert.equal(now.single.warnBar, 'past')
  const old = parseScene(JSON.stringify({ ...now, single: { ...now.single, warnBar: undefined } }))
  assert.equal(old?.single.warnBar, 'whole')
  assert.equal(parseScene(JSON.stringify(digital({ warnBar: 'blink' as never }))), null)
})

test('a marker is never split', () => {
  assert.equal(arc(digital({}))?.warn, 'past')
  assert.equal(arc(digital({ bar: 'marker' }))?.warn, 'whole')
  assert.equal(arc(digital({ bar: 'marker', warnBar: 'fade' }))?.warn, 'fade')
})

test('an older gauge is noticed only when it matters', () => {
  assert.equal(needsWarnStyles(digital({})), true)
  assert.equal(needsWarnStyles(digital({}), ['whole', 'past', 'fade']), false)
  assert.equal(needsWarnStyles(digital({ warnBar: 'whole' })), false)
  assert.equal(needsWarnStyles(defaultScene()), false)
})
