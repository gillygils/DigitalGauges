// A pretend gauge that answers the app's messages like the real program does
// (firmware/README.md, "Messages"), so the app can be tried without one.
import { crc32 } from '../gauge/crc.ts'
import type { Pipe } from '../link/link.ts'
import { SOURCES, isCustom } from '../gauge/sources.ts'
import { customOn, unpackSetup } from '../sensors/setup.ts'
import { MAX_CUSTOM } from '../gauge/custom.ts'

const BLOCK = 4096
const SLOTS = 8
const EMPTY_SETUP = '{"version":1,"demo":true,"inputs":[],"can":{"mode":"off","signals":[]}}'

/** What a gauge program says it can do. */
export interface Program { version: string; parts?: string[]; sources?: string[]; extras?: string[] }
const NEWEST: Program = { version: '1.5.0', parts: ['needle', 'arc', 'number', 'alert', 'nodata', 'sprite', 'fill', 'particles', 'pointer'], sources: SOURCES.map((s) => s.id), extras: ['i4', 'show', 'backgrounds', 'flash', 'outline', 'custom'] }
/** From before gauges could show anything but the first eight readings. */
export const OLD_PROGRAM: Program = { version: '1.2.0' }
const FIRST_SOURCES = ['speed', 'rpm', 'coolant_temp', 'boost', 'lambda', 'fuel_pressure', 'oil_pressure', 'battery']

export interface PretendFace { slot: number; name: string }
interface Incoming { bytes: number; crc: number; packed: boolean; setup: boolean; raw: number; got: Uint8Array[]; pending: number[] }

export class PretendGauge {
  readonly id: string
  name: string
  on = true
  faces: PretendFace[] = []
  current = -1
  night = false
  demoOn = false
  setup = EMPTY_SETUP
  program = NEWEST
  /** Shown on its screen while a new connection waits for it. */
  code: string | null = null
  saving = false
  /** Bytes a second. About what a phone manages over Bluetooth, as a guess until it is measured. */
  speed = 12_000
  /** Called when anything on its screen changes. */
  onChange = () => {}
  private pipe: Pipe | null = null
  private patience: ReturnType<typeof setTimeout> | undefined

  constructor(id: string, name: string) {
    this.id = id
    this.name = name
  }

  get connected() { return !!this.pipe }
  /** Whether its readings are made up, as the real one decides it. */
  get madeUp() { return this.demoOn || JSON.parse(this.setup).demo === true }

  /** Turning it off drops the connection. What it saved stays. */
  power(on: boolean) {
    this.on = on
    this.demoOn = false
    if (!on) this.hangUp()
    this.onChange()
  }

  hangUp() {
    clearTimeout(this.patience)
    const p = this.pipe
    this.pipe = null
    this.code = null
    this.saving = false
    p?.onClose()
    this.onChange()
  }

  connect(): Pipe {
    this.hangUp()
    this.code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
    const given = this.code
    let text = '', incoming: Incoming | null = null, asked = false
    const say = (line: string, after = 60) => {
      const b = new TextEncoder().encode(line + '\n')
      setTimeout(() => {
        if (this.pipe !== pipe) return
        for (let i = 0; i < b.length; i += 180) pipe.onData(b.slice(i, i + 180))
      }, after)
    }
    const pipe: Pipe = {
      onData: () => {}, onClose: () => {}, key: this.key,
      close: async () => { if (this.pipe === pipe) this.hangUp() },
      write: async (bytes) => {
        if (this.pipe !== pipe) throw new Error('The connection to the gauge was lost.')
        if (!incoming) {
          text += new TextDecoder().decode(bytes)
          const lines = text.split('\n')
          text = lines.pop()!
          for (const line of lines) if (line[0] === '@') incoming = command(line) ?? incoming
          return
        }
        // Takes as long as sending it would.
        for (let left = bytes.length; left > 0; left -= this.speed / 20) await new Promise((r) => setTimeout(r, 50))
        incoming.pending.push(...bytes)
        const have = incoming.got.reduce((n, b) => n + b.length, 0)
        const size = Math.min(BLOCK, incoming.bytes - have)
        if (incoming.pending.length < size + 4) return
        const block = Uint8Array.from(incoming.pending)
        incoming.pending = []
        const data = block.slice(0, size)
        const index = incoming.got.length
        if (crc32(data) !== new DataView(block.buffer).getUint32(size, true)) return say(`@RETRY ${index}`)
        incoming.got.push(data)
        say(`@OK ${index}`, 5)
        if (have + size === incoming.bytes) {
          const done = incoming
          incoming = null
          void finish(done)
        }
      },
    }

    const command = (line: string): Incoming | null => {
      if (this.code) {
        if (line === `@CODE ${given}`) {
          this.code = null
          clearTimeout(this.patience)
          this.onChange()
          say('@UNLOCKED')
        } else if (line.startsWith('@CODE ')) {
          say('@ERROR that is not the code on the gauge')
          setTimeout(() => { if (this.pipe === pipe) this.hangUp() }, 200)
        } else {
          if (line === '@HELLO') {
            if (!asked) this.patience = setTimeout(() => { if (this.pipe === pipe && this.code) this.hangUp() }, 60_000)
            asked = true
            say('@LOCKED')
          }
          say('@ERROR the gauge is waiting for the code on its screen')
        }
        return null
      }
      const [word, a, b, c] = line.split(' ')
      const slot = Number(a)
      if (word === '@HELLO') {
        say('@GAUGE ' + JSON.stringify({ id: this.id, name: this.name, ...this.program, link: 6, format: 1, screen: [480, 480], maxBytes: 0x140000, slots: SLOTS, current: this.current,
          night: this.night, demo: this.madeUp, deflate: true, warnStyles: ['whole', 'past', 'fade', 'bands'], faces: this.faces }))
      } else if (word === '@SEND' || word === '@SENDZ' || word === '@SETUP') {
        if (word !== '@SETUP' && this.faces.length >= SLOTS) say('@ERROR the gauge is full. Delete a face first')
        else {
          say(`@READY ${BLOCK}`)
          return { bytes: slot, crc: parseInt(b, 16), packed: word === '@SENDZ', setup: word === '@SETUP', raw: Number(c), got: [], pending: [] }
        }
      } else if (word === '@GETSETUP') say(`@CURRENT ${this.setup}`)
      else if (word === '@SHOW' || word === '@DELETE') {
        if (!this.faces.some((f) => f.slot === slot)) say('@ERROR there is no face there')
        else {
          if (word === '@SHOW') this.current = slot
          else {
            this.faces = this.faces.filter((f) => f.slot !== slot)
            if (this.current === slot) this.current = this.faces[0]?.slot ?? -1
          }
          say('@DONE')
        }
      } else if (word === '@NIGHT') { this.night = a === '1'; say('@DONE') }
      else if (word === '@DEMO') { this.demoOn = a === '1'; say('@DONE') }
      else if (word === '@NAME') { this.name = line.slice(6).trim(); say('@DONE') }
      else say('@ERROR unknown message')
      this.onChange()
      return null
    }

    const finish = async (f: Incoming) => {
      const all = new Uint8Array(f.bytes)
      let at = 0
      for (const b of f.got) { all.set(b, at); at += b.length }
      if (crc32(all) !== f.crc) return say('@ERROR the file arrived damaged')
      this.saving = true
      this.onChange()
      say('@SAVING')
      await new Promise((r) => setTimeout(r, f.setup ? 500 : 1400))
      try {
        if (f.setup) {
          const text = new TextDecoder().decode(all)
          const next = unpackSetup(text)
          for (const s of [...next.sensors, ...next.messages, ...next.signals]) this.check(String(s.source))
          if (customOn(next).length > MAX_CUSTOM) throw new Error('too many readings of your own')
          this.setup = text
          say('@SAVED 0')
        } else {
          const file = f.packed ? new Uint8Array(await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : all
          if (new TextDecoder().decode(file.slice(0, 4)) !== 'DGF1' || (f.packed && file.length !== f.raw)) throw new Error('this is not a face file')
          const head = new DataView(file.buffer)
          const { name, channels } = JSON.parse(new TextDecoder().decode(file.slice(head.getUint32(16, true), head.getUint32(16, true) + head.getUint32(20, true)))) as { name: string; channels?: Record<string, { source: string }> }
          for (const c of Object.values(channels ?? {})) this.check(c.source)
          const old = this.faces.find((x) => x.name === name)
          const slot = [...Array(SLOTS).keys()].find((i) => !this.faces.some((x) => x.slot === i))!
          this.faces = [...this.faces.filter((x) => x !== old), { slot, name }]
          this.current = slot
          say(`@SAVED ${slot}`)
        }
      } catch (e) {
        say(`@ERROR ${(e as Error).message}`)
      }
      this.saving = false
      this.onChange()
    }

    this.pipe = pipe
    this.onChange()
    return pipe
  }

  /** Refuses a reading its program does not know, like the real one. */
  private check(source: string) {
    if (isCustom(source) ? !this.program.extras?.includes('custom') : !(this.program.sources ?? FIRST_SOURCES).includes(source)) throw new Error(`unknown source: ${source}`)
  }

  /** The name it left the factory with. */
  get key() { return `Gauge-${this.id.slice(-4)}` }
}
