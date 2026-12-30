import assert from 'node:assert/strict'
import test from 'node:test'
import { PretendGauge } from '../src/demo/pretend.ts'
import { crc32 } from '../src/gauge/crc.ts'
import { GaugeLink, LockedError, type GaugeInfo } from '../src/link/link.ts'
import { addSensor, emptySetup, packSetup } from '../src/sensors/setup.ts'

/** As small as a face file can be here: a header and a name. */
function face(name: string): Uint8Array {
  const layout = new TextEncoder().encode(JSON.stringify({ name, pad: 'x'.repeat(9000) }))
  const file = new Uint8Array(32 + layout.length)
  file.set(new TextEncoder().encode('DGF1'))
  file.set(layout, 32)
  const head = new DataView(file.buffer)
  head.setUint32(16, 32, true)
  head.setUint32(20, layout.length, true)
  head.setUint32(12, crc32(file.subarray(32)), true)
  return file
}
const open = async (g: PretendGauge): Promise<{ link: GaugeLink; info: GaugeInfo }> => {
  const link = new GaugeLink(g.connect())
  await assert.rejects(link.hello(1), LockedError)
  await new Promise((r) => setTimeout(r, 30)) // Nobody types faster than this.
  await link.unlock(g.code!)
  return { link, info: await link.hello(1) }
}
const fresh = () => Object.assign(new PretendGauge('A1B2C3D41A2B', 'Gauge-1A2B'), { speed: 1e9 })

test('the pretend gauge takes a code, a face, a name and sensors like a real one', async () => {
  const g = fresh()
  const { link, info } = await open(g)
  assert.deepEqual([info.id, info.name, info.demo, info.faces.length], ['A1B2C3D41A2B', 'Gauge-1A2B', true, 0])
  await link.sendFace(face('Boost'), info, () => {})
  await link.sendFace(face('Boost'), info, () => {})
  await link.rename('Left')
  await link.sendSetup(packSetup(addSensor(emptySetup(), 'boost')), () => {})
  const now = await link.info()
  assert.deepEqual([now.faces.map((f) => f.name), now.name, now.demo], [['Boost'], 'Left', false])
  assert.equal(now.current, now.faces[0].slot)
})

test('a wrong code hangs up, and switching it off keeps what it saved', async () => {
  const g = fresh()
  const link = new GaugeLink(g.connect())
  await assert.rejects(link.hello(1), LockedError)
  await new Promise((r) => setTimeout(r, 30)) // Nobody types faster than this.
  await assert.rejects(link.unlock(g.code === '000000' ? '111111' : '000000'), /not the code/)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(g.connected, false)
  const next = await open(g)
  await next.link.sendFace(face('A'), next.info, () => {})
  let lost = false
  next.link.onClose = () => { lost = true }
  g.power(false)
  g.power(true)
  assert.deepEqual([lost, g.faces.length], [true, 1])
})
