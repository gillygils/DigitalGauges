import assert from 'node:assert/strict'
import test from 'node:test'
import { inflateRawSync } from 'node:zlib'
import { crc32 } from '../src/gauge/crc.ts'
import { GaugeLink, LockedError, type GaugeInfo, type Pipe } from '../src/link/link.ts'

/** A pretend gauge that follows the firmware's messages. */
function fakeGauge(o: { deflate?: boolean; damage?: number[]; piece?: number; answer?: (line: string) => string | null } = {}) {
  let text = '', want: { bytes: number; crc: number; kind: string; raw: number } | null = null
  let got: Uint8Array[] = [], pending: number[] = [], packets = 0
  const files: Record<string, Uint8Array> = {}
  const log = { careful: 0, retries: 0, wire: 0 }
  const say = (line: string) => {
    const b = new TextEncoder().encode(line + '\n')
    // Bluetooth cuts long answers into pieces.
    for (let i = 0; i < b.length; i += o.piece ?? 999) { const part = b.slice(i, i + (o.piece ?? 999)); setTimeout(() => pipe.onData(part)) }
  }
  const pipe: Pipe = {
    onData: () => {}, onClose: () => {}, careful: () => { log.careful++ }, close: async () => {},
    async write(bytes) {
      if (want) {
        log.wire += bytes.length
        pending.push(...bytes)
        const have = got.reduce((n, b) => n + b.length, 0)
        const size = Math.min(4096, want.bytes - have)
        if (pending.length < size + 4) return
        const block = Uint8Array.from(pending)
        pending = []
        if (o.damage?.includes(++packets)) block[3] ^= 255
        const data = block.slice(0, size)
        if (crc32(data) !== new DataView(block.buffer).getUint32(size, true)) { log.retries++; return say(`@RETRY ${got.length}`) }
        got.push(data)
        say(`@OK ${got.length - 1}`)
        if (have + size < want.bytes) return
        const all = Uint8Array.from(got.flatMap((b) => [...b]))
        assert.equal(crc32(all), want.crc)
        files[want.kind] = want.kind === '@SENDZ' ? inflateRawSync(all) : all
        if (want.raw) assert.equal(files[want.kind].length, want.raw)
        want = null
        say('@SAVING')
        return say('@SAVED 0')
      }
      text += new TextDecoder().decode(bytes)
      const lines = text.split('\n')
      text = lines.pop()!
      for (const line of lines) {
        const [word, size, crc, raw] = line.split(' ')
        const special = o.answer?.(line)
        if (special) say(special)
        else if (word === '@HELLO') say('@LIVE {}\nGauge ready\n@GAUGE ' + JSON.stringify({ link: 2, format: 1, maxBytes: 1310720, slots: 8, current: 0, night: false, deflate: o.deflate, faces: [{ slot: 0, name: 'Räd "x"' }] }))
        else if (/^@(SEND|SENDZ|SETUP)$/.test(word)) { want = { bytes: Number(size), crc: parseInt(crc, 16), kind: word, raw: Number(raw ?? 0) }; got = []; say('@READY 4096') }
        else if (word) say('@DONE')
      }
    },
  }
  return { pipe, files, log }
}
const face = Uint8Array.from({ length: 50001 }, (_, i) => (i % 700 < 600 ? 0 : i))

test('the check matches the zip kind of CRC-32', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926))

test('a face arrives whole, with damaged blocks sent again', async () => {
  const g = fakeGauge({ damage: [2, 5, 6], piece: 20 })
  const link = new GaugeLink(g.pipe)
  const info = await link.hello(1)
  assert.equal(info.faces[0].name, 'Räd "x"')
  const seen: number[] = []
  await link.sendFace(face, info, (p) => seen.push(p))
  assert.deepEqual(g.files['@SEND'], face)
  assert.equal(g.log.retries, 3)
  assert.equal(g.log.careful, 3)
  assert.equal(seen.at(-1), 1)
})

test('a gauge that can unpack gets a smaller file', async () => {
  const g = fakeGauge({ deflate: true })
  const link = new GaugeLink(g.pipe)
  await link.sendFace(face, await link.hello(1), () => {})
  assert.deepEqual(new Uint8Array(g.files['@SENDZ']), face)
  assert.ok(g.log.wire < face.length / 4)
})

test('a setup and other requests can wait in line', async () => {
  const g = fakeGauge()
  const link = new GaugeLink(g.pipe)
  await Promise.all([link.hello(1), link.sendSetup('{"version":1}', () => {}), link.show(0), link.night(true)])
  assert.equal(new TextDecoder().decode(g.files['@SETUP']), '{"version":1}')
})

test('refusals, old programs, silence and lost connections are explained', async () => {
  const info = { maxBytes: 1e6 } as GaugeInfo
  const says = (answer: string) => new GaugeLink(fakeGauge({ answer: () => answer }).pipe)
  await assert.rejects(says('@ERROR the gauge is full').sendFace(face, info, () => {}), /The gauge said: the gauge is full\./)
  await assert.rejects(says('@GAUGE {"link":1,"format":1}').hello(3), /different versions/)
  await assert.rejects(says('@GAUGE {"li').hello(1), /damaged/)
  await assert.rejects(says('nothing').hello(1), /did not answer/)
  const g = fakeGauge({ answer: () => 'nothing' })
  const link = new GaugeLink(g.pipe)
  let closed = 0
  link.onClose = () => closed++
  const wait = link.show(0)
  setTimeout(() => g.pipe.onClose(), 20)
  await assert.rejects(wait, /connection to the gauge was lost/)
  await assert.rejects(link.show(0), /not connected/)
  assert.equal(closed, 1)
  await assert.rejects(new GaugeLink(g.pipe).sendFace(face, { maxBytes: 10 } as GaugeInfo, () => {}), /too big/)
})

test('a locked gauge asks for its code once, then works', async () => {
  let locked = true, hellos = 0
  const g = fakeGauge({ answer: (line) => {
    if (line === '@HELLO') hellos++
    if (line === '@CODE 012345') { locked = false; return '@UNLOCKED' }
    if (line.startsWith('@CODE')) return '@ERROR that is not the code on the gauge'
    if (!locked) return null
    return line === '@HELLO' ? '@LOCKED\n@ERROR the gauge is waiting for the code on its screen' : line ? '@ERROR locked' : null
  } })
  const link = new GaugeLink(g.pipe)
  await assert.rejects(link.hello(3), LockedError)
  assert.equal(hellos, 1)
  await new Promise((r) => setTimeout(r, 10))
  await assert.rejects(link.unlock('999999'), /not the code/)
  await link.unlock('012345')
  assert.equal((await link.hello(1)).link, 2)
})
