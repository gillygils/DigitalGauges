// Reads animated GIFs. Browsers only show them, and most cannot hand out the
// frames, the ones on iPhones among them.

export interface GifFrame { /** RGBA of the whole picture. Changes with the next frame, so copy what you keep. */ data: Uint8ClampedArray; w: number; h: number; /** In seconds. */ delay: number }

/** Calls `each` for every frame. Return false from it to stop. Throws if it is not a GIF. */
export function readGif(b: Uint8Array, each: (f: GifFrame) => boolean | void): void {
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'GIF8') throw new Error('not a GIF')
  let at = 6
  const word = () => { const v = b[at] | (b[at + 1] << 8); at += 2; return v }
  const table = (flags: number) => { const n = 3 * 2 ** ((flags & 7) + 1), t = b.subarray(at, at + n); at += n; return t }
  const skip = () => { while (b[at]) at += b[at] + 1; at++ }
  const w = word(), h = word(), flags = b[at]
  at += 3
  if (!w || !h || w * h > 5e7) throw new Error('bad size')
  const common = flags & 128 ? table(flags) : null
  const data = new Uint8ClampedArray(w * h * 4)
  let delay = 0.1, clear = -1, dispose = 0
  while (at < b.length) {
    const kind = b[at++]
    if (kind === 0x3b) return
    if (kind === 0x21) {
      if (b[at++] === 0xf9) {
        const f = b[at + 1], wait = b[at + 2] | (b[at + 3] << 8)
        dispose = (f >> 2) & 7
        clear = f & 1 ? b[at + 4] : -1
        // Browsers show very short times as a tenth of a second.
        delay = wait < 2 ? 0.1 : wait / 100
      }
      skip()
      continue
    }
    if (kind !== 0x2c) return
    const x0 = word(), y0 = word(), fw = word(), fh = word(), f = b[at++]
    const colors = f & 128 ? table(f) : common
    const bits = b[at++], bytes: number[] = []
    while (b[at]) { for (let i = 1; i <= b[at]; i++) bytes.push(b[at + i]); at += b[at] + 1 }
    at++
    if (!colors || bits < 1 || bits > 11) throw new Error('damaged GIF')
    const px = unpack(bytes, bits, fw * fh)
    const before = dispose === 3 ? new Uint8ClampedArray(data) : null
    const rows = f & 64 ? [[0, 8], [4, 8], [2, 4], [1, 2]].flatMap(([from, step]) => { const out = []; for (let y = from; y < fh; y += step) out.push(y); return out }) : null
    for (let i = 0; i < fw * fh; i++) {
      const line = Math.floor(i / fw), x = x0 + (i % fw), y = y0 + (rows ? rows[line] : line), c = px[i]
      if (c === clear || x >= w || y >= h) continue
      const o = (y * w + x) * 4
      data[o] = colors[c * 3]; data[o + 1] = colors[c * 3 + 1]; data[o + 2] = colors[c * 3 + 2]; data[o + 3] = 255
    }
    if (each({ data, w, h, delay }) === false) return
    if (before) data.set(before)
    else if (dispose === 2) for (let y = y0; y < Math.min(h, y0 + fh); y++) data.fill(0, (y * w + x0) * 4, (y * w + Math.min(w, x0 + fw)) * 4)
    delay = 0.1; clear = -1; dispose = 0
  }
}

/** The packing inside a GIF (LZW). */
function unpack(bytes: number[], bits: number, count: number): Uint8Array {
  const out = new Uint8Array(count), reset = 1 << bits, end = reset + 1
  const before = new Uint16Array(4096), last = new Uint8Array(4096), stack = new Uint8Array(4097)
  for (let i = 0; i < reset; i++) last[i] = i
  let size = bits + 1, next = end + 1, old = -1, first = 0, held = 0, have = 0, o = 0
  for (const byte of bytes) {
    held |= byte << have
    have += 8
    while (have >= size) {
      let code = held & ((1 << size) - 1)
      held >>= size
      have -= size
      if (code === end) return out
      if (code === reset) { size = bits + 1; next = end + 1; old = -1; continue }
      const now = code
      let n = 0
      if (old >= 0 && code >= next) { stack[n++] = first; code = old }
      while (code >= reset && n < 4096) { stack[n++] = last[code]; code = before[code] }
      first = last[code]
      stack[n++] = first
      while (n && o < count) out[o++] = stack[--n]
      if (old >= 0 && next < 4096) {
        before[next] = old
        last[next++] = first
        if (next === 1 << size && size < 12) size++
      }
      old = now
    }
  }
  return out
}
