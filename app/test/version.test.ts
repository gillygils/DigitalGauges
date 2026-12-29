import assert from 'node:assert/strict'
import test from 'node:test'
import { compareVersions, readReleases, versionState, type Release } from '../src/link/version.ts'

const releases: Release[] = ['1.10.0', '1.9.0', '1.1.0', '1.0.0'].map((version) => ({ version, date: '2026-12-29', notes: [version] }))
const missing = (v?: string) => { const s = versionState(v, releases); return s.state === 'old' ? s.missing.map((r) => r.version) : s.state }

test('versions compare part by part', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.ok(compareVersions('1.9', '1.9.1') < 0)
  assert.equal(compareVersions('2.0', '2.0.0'), 0)
})

test('a gauge is told exactly what it is missing', () => {
  assert.deepEqual(missing('1.1.0'), ['1.10.0', '1.9.0'])
  assert.deepEqual(missing(undefined), ['1.10.0', '1.9.0', '1.1.0'])
  assert.equal(missing('1.10.0'), 'current')
  assert.equal(missing('2.0.0'), 'newer')
  assert.equal(versionState('1.0.0', []).state, 'unknown')
})

test('release notes with slips do not break the page', () => {
  assert.deepEqual(readReleases(undefined), [])
  assert.deepEqual(readReleases([null, { version: 'x', notes: [] }, { version: '1.0.0' }, releases[3], releases[0]]).map((r) => r.version), ['1.10.0', '1.0.0'])
})
