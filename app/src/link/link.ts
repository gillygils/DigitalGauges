// Talks to the gauge. The messages are the firmware's (firmware/README.md,
// "Messages"), and are the same over Bluetooth and USB.
import { crc32 } from '../gauge/crc.ts'

/** A two-way stream of bytes, whatever carries it. */
export interface Pipe {
  write(bytes: Uint8Array): Promise<void>
  onData: (bytes: Uint8Array) => void
  onClose: () => void
  close(): Promise<void>
  /** Called when bytes went missing, so a pipe can send more carefully. */
  careful?(): void
  /** What tells this gauge apart when its firmware sends no id. */
  key?: string
}

export interface GaugeFace { slot: number; name: string }
export interface GaugeInfo {
  /** Permanent for each board, and the name its owner gave it. Older firmware leaves both out. */
  id?: string
  name?: string
  /** Of the gauge program. Programs before 1.1.0 leave it out. */
  version?: string
  link: number
  format: number
  screen: [number, number]
  maxBytes: number
  slots: number
  current: number
  night: boolean
  faces: GaugeFace[]
  /** Set by firmware that accepts `@SENDZ`, a face packed with raw deflate. */
  deflate?: boolean
  /** Whether the readings are made up. Older firmware leaves it out. */
  demo?: boolean
  /** Ways a bar can show a warning. Older firmware only knows "whole". */
  warnStyles?: string[]
  /** Kinds of parts and readings it knows. Programs before 1.3.0 leave these three out. */
  parts?: string[]
  sources?: string[]
  /** `custom` means it takes readings the user made up. */
  extras?: string[]
}

interface Waiting { words: string[]; done: (line: string) => void; fail: (e: Error) => void; timer: ReturnType<typeof setTimeout> }

const LONGEST_LINE = 20000

export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const packed = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(packed).arrayBuffer())
}

/** The gauge shows a code on its screen, and answers nothing until it gets it. */
export class LockedError extends Error {
  constructor() { super('The gauge is waiting for the code on its screen.') }
}

/** The gauge keeps up to 24 bytes, and a cut must not split a letter. */
export function gaugeName(text: string): string {
  let out = ''
  for (const ch of text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()) {
    if (new TextEncoder().encode(out + ch).length > 24) break
    out += ch
  }
  return out.trim()
}

export class GaugeLink {
  private readonly pipe: Pipe
  private waiting: Waiting | null = null
  private early: string[] = []
  private decoder = new TextDecoder()
  private text = ''
  private closed = false
  private queue: Promise<unknown> = Promise.resolve()
  onClose = () => {}
  /** Hears the lines the gauge sends by itself. */
  onReport: (line: string) => void = () => {}

  constructor(pipe: Pipe) {
    this.pipe = pipe
    pipe.onData = (b) => this.receive(b)
    pipe.onClose = () => {
      if (this.closed) return
      this.closed = true
      this.settle((w) => w.fail(new Error('The connection to the gauge was lost.')))
      this.onClose()
    }
  }

  get key() { return this.pipe.key }

  close(): Promise<void> {
    this.closed = true
    this.settle((w) => w.fail(new Error('Disconnected.')))
    return this.pipe.close()
  }

  private settle(how: (w: Waiting) => void) {
    const w = this.waiting
    if (!w) return
    this.waiting = null
    clearTimeout(w.timer)
    how(w)
  }

  private receive(bytes: Uint8Array) {
    this.text += this.decoder.decode(bytes, { stream: true })
    const lines = this.text.split('\n')
    this.text = lines.pop()!.slice(-LONGEST_LINE)
    for (const raw of lines) {
      const line = raw.trim()
      // Reports arrive at any time and answer nothing.
      if (line[0] !== '@') continue
      if (/^@(FPS|LIVE|MSG|PID) /.test(line)) { this.onReport(line); continue }
      this.early.push(line)
      this.match()
    }
  }

  private match() {
    while (this.waiting && this.early.length) {
      const line = this.early.shift()!
      if (line.startsWith('@ERROR')) this.settle((w) => w.fail(new Error(`The gauge said: ${line.slice(7)}.`)))
      else if (this.waiting.words.some((w) => line === w || line.startsWith(w + ' '))) this.settle((w) => w.done(line))
    }
  }

  /** Waits for a line starting with one of `words`. An @ERROR line always ends the wait. */
  private reply(words: string[], ms: number): Promise<string> {
    const answer = new Promise<string>((done, fail) => {
      if (this.closed) return fail(new Error('The gauge is not connected.'))
      const timer = setTimeout(() => this.settle((w) => w.fail(new Error('The gauge did not answer.'))), ms)
      this.waiting = { words, done, fail, timer }
      this.match()
    })
    answer.catch(() => {})
    return answer
  }

  private async ask(text: string, words: string[], ms = 6000): Promise<string> {
    this.early = []
    const answer = this.reply(words, ms)
    await this.pipe.write(new TextEncoder().encode(text + '\n'))
    return answer
  }

  /** One request at a time, so answers cannot be mixed up. */
  private turn<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job)
    this.queue = next.catch(() => {})
    return next
  }

  private async askInfo(ms?: number): Promise<GaugeInfo> {
    const line = await this.ask('@HELLO', ['@GAUGE', '@LOCKED'], ms)
    if (line === '@LOCKED') throw new LockedError()
    try {
      return JSON.parse(line.slice(7))
    } catch {
      throw new Error('The answer from the gauge was damaged. Try again.')
    }
  }

  info = () => this.turn(() => this.askInfo())

  /** Says hello until the gauge answers. Opening a USB port can restart it. Throws a LockedError if it wants its code. */
  hello = (tries: number, ms = 1500) => this.turn(async () => {
    await this.pipe.write(new TextEncoder().encode('\n'))
    for (let i = 1; ; i++) {
      try {
        const info = await this.askInfo(ms)
        if (info.link < 2 || info.format !== 1) throw new RangeError('The gauge and the app are different versions. Update the gauge program.')
        return info
      } catch (e) {
        if (this.closed || i >= tries || e instanceof RangeError || e instanceof LockedError) throw e
      }
    }
  })

  /** Sends the code from the gauge's screen. After a wrong one the gauge hangs up. */
  unlock = (code: string) => this.turn(() => this.ask(`@CODE ${code}`, ['@UNLOCKED']))

  show = (slot: number) => this.turn(() => this.ask(`@SHOW ${slot}`, ['@DONE'], 10000))
  remove = (slot: number) => this.turn(() => this.ask(`@DELETE ${slot}`, ['@DONE'], 20000))
  night = (on: boolean) => this.turn(() => this.ask(`@NIGHT ${on ? 1 : 0}`, ['@DONE']))
  rename = (name: string) => this.turn(() => this.ask(`@NAME ${name}`, ['@DONE'], 10000))
  /** Made-up readings, until the gauge restarts. */
  demo = (on: boolean) => this.turn(() => this.ask(`@DEMO ${on ? 1 : 0}`, ['@DONE']))
  /** Asks for the car's messages and what the gauge makes of them. Has to be repeated within 5 seconds, and nothing answers it. */
  hear = (messages: boolean, live: boolean) => this.turn(() => this.pipe.write(new TextEncoder().encode(`@WATCH ${messages ? 1 : 0}\n@LIVE ${live ? 1 : 0}\n`)))
  readSetup = () => this.turn(async () => (await this.ask('@GETSETUP', ['@CURRENT'])).slice(9))

  /** Sends a face, packed smaller when the gauge can unpack it. */
  sendFace = (bytes: Uint8Array, info: GaugeInfo, progress: (share: number) => void) => this.turn(async () => {
    if (bytes.length > info.maxBytes) throw new Error('This design is too big for the gauge.')
    if (info.deflate && typeof CompressionStream !== 'undefined') {
      const small = await deflate(bytes)
      if (small.length < bytes.length) return this.sendBytes(`@SENDZ ${small.length} ${crc32(small).toString(16)} ${bytes.length}`, small, progress)
    }
    return this.sendBytes(`@SEND ${bytes.length} ${crc32(bytes).toString(16)}`, bytes, progress)
  })

  sendSetup = (text: string, progress: (share: number) => void) => this.turn(() => {
    const bytes = new TextEncoder().encode(text)
    return this.sendBytes(`@SETUP ${bytes.length} ${crc32(bytes).toString(16)}`, bytes, progress)
  })

  /** Sends in checked blocks, and waits until the gauge has saved it. */
  private async sendBytes(command: string, bytes: Uint8Array, progress: (share: number) => void): Promise<void> {
    const size = Number((await this.ask(command, ['@READY'])).split(' ')[1])
    if (!(size > 0)) throw new Error('The gauge gave an answer the app does not know.')
    const blocks = Math.ceil(bytes.length / size)
    for (let i = 0; i < blocks; i++) {
      const data = bytes.subarray(i * size, (i + 1) * size)
      const packet = new Uint8Array(data.length + 4)
      packet.set(data)
      new DataView(packet.buffer).setUint32(data.length, crc32(data), true)
      for (;;) {
        // The gauge asks again after 3 seconds of silence, so wait longer than that.
        const answer = this.reply(['@OK', '@RETRY'], 20000)
        await this.pipe.write(packet)
        if (await answer === `@OK ${i}`) break
        this.pipe.careful?.()
      }
      progress((i + 1) / blocks)
    }
    await this.reply(['@SAVED'], 60000)
  }
}
