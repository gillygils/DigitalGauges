// Builds the faces/test_*.dgf files from the drawing code in animated_mockup.html and
// umbrella_mockup.html. They try out every animated part of the face format on the
// gauge. The finished faces come from the app. Needs Playwright:
//   node firmware/tools/make_animated_test.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { crc32 } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const at = (p) => fileURLToPath(new URL(p, import.meta.url))
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto('file://' + at('animated_mockup.html'))
await page.waitForFunction(() => document.fonts.check('600 40px BC'))

// The second mockup's drawing functions, without its page.
const umbrella = readFileSync(at('umbrella_mockup.html'), 'utf8').match(/<script>([\s\S]*?)const \$=/)[1]
await page.addScriptTag({ content: `window.U = (() => {${umbrella}
  return { handle, needle, MA, tipA, ribA, VAL, angA, M, tipB, ribB, NUM, angB, drawC, CREAM, RED, text }})()` })

const faces = await page.evaluate(() => {
  const paper = (w, h) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
    return [c, c.getContext('2d', { willReadFrequently: true })]
  }
  const hex = (n) => '#' + n.toString(16).padStart(6, '0').toUpperCase()

  /** Frames as a 16-color picture. Color 0 is clear unless `solid`. */
  function i4(w, h, frames, scale, draw, solid = false) {
    const pixels = [], count = new Map()
    for (let f = 0; f < frames; f++) {
      const [, g] = paper(w, h)
      g.scale(1 / scale, 1 / scale)
      draw(g, f)
      const px = g.getImageData(0, 0, w, h).data
      for (let i = 0; i < px.length; i += 4) {
        const c = px[i + 3] < 128 ? -1 : (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]
        pixels.push(c)
        if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1)
      }
    }
    const far = (a, b) => Math.abs((a >> 16) - (b >> 16)) + Math.abs((a >> 8 & 255) - (b >> 8 & 255)) + Math.abs((a & 255) - (b & 255))
    const colors = []
    for (const [c] of [...count].sort((a, b) => b[1] - a[1]))
      if (colors.length < (solid ? 16 : 15) && colors.every((k) => far(k, c) > 40)) colors.push(c)
    const known = new Map(colors.map((c, i) => [c, i]))
    const index = (c) => {
      if (!known.has(c)) known.set(c, colors.reduce((best, k, i) => (far(k, c) < far(colors[best], c) ? i : best), 0))
      return known.get(c)
    }
    const row = Math.ceil(w / 2), bytes = new Array(row * h * frames).fill(0)
    pixels.forEach((c, i) => {
      const v = c < 0 ? 0 : index(c) + (solid ? 0 : 1), x = i % w
      bytes[Math.floor(i / w) * row + (x >> 1)] |= x & 1 ? v : v << 4
    })
    const dim = (c) => ((c >> 16) * 0.6 << 16) | ((c >> 8 & 255) * 0.5 << 8) | (c & 255) * 0.45
    const list = (f) => [...(solid ? [] : [null]), ...colors.map((c) => hex(f(c)))]
    return { format: 'i4', w, h, frames, colors: { day: list((c) => c), night: list(dim) }, bytes }
  }
  function a4(w, h, draw, more = {}) {
    const [, g] = paper(w, h)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineJoin = 'round'
    draw(g)
    const px = g.getImageData(0, 0, w, h).data, row = Math.ceil(w / 2), bytes = new Array(row * h).fill(0)
    for (let i = 0; i < w * h; i++) bytes[Math.floor(i / w) * row + (i % w >> 1)] |= Math.round(px[i * 4 + 3] / 17) << (i % w & 1 ? 0 : 4)
    return { format: 'a4', w, h, bytes, ...more }
  }
  const plain = (color) => {
    const n = parseInt(color.slice(1), 16), v = ((n >> 8) & 0xF800) | ((n >> 5) & 0x7E0) | ((n >> 3) & 31), bytes = new Array(460800)
    for (let i = 0; i < 460800; i += 2) { bytes[i] = v & 255; bytes[i + 1] = v >> 8 }
    return { format: 'rgb565', w: 480, h: 480, bytes }
  }
  /** A picture drawn in exact flat colors: every pixel takes the one that covers most of it. Color 0 is clear unless `solid`. */
  function flat(w, h, keys, draw, solid = false) {
    const [, g] = paper(w * 4, h * 4)
    g.scale(4, 4)
    draw(g)
    const px = new Uint32Array(g.getImageData(0, 0, w * 4, h * 4).data.buffer), row = Math.ceil(w / 2), bytes = new Array(row * h).fill(0)
    const known = new Map(keys.map((k, i) => [(0xFF000000 | parseInt(k.slice(5, 7) + k.slice(3, 5) + k.slice(1, 3), 16)) >>> 0, i + (solid ? 0 : 1)]))
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const votes = new Array(17).fill(0)
        for (let j = 0; j < 16; j++) {
          const c = px[(y * 4 + (j >> 2)) * w * 4 + x * 4 + (j & 3)], i = known.get(c)
          if (i !== undefined) votes[i]++
          else if (!solid && c >>> 24 < 128) votes[0]++
        }
        bytes[y * row + (x >> 1)] |= votes.indexOf(Math.max(...votes)) << (x & 1 ? 0 : 4)
      }
    return { format: 'i4', w, h, bytes }
  }
  const night = (c) => c && hex(((parseInt(c.slice(1, 3), 16) * 0.6) << 16) | ((parseInt(c.slice(3, 5), 16) * 0.5) << 8) | (parseInt(c.slice(5, 7), 16) * 0.45))
  const lists = (day) => ({ day, night: day.map(night) })
  const pair = (day, night = day) => ({ day, night })

  function face(name, source, scale, offset, build) {
    const assets = {}, elements = [], backgrounds = []
    const part = (type, more) => elements.push({ type, channel: 'r', ...more })
    const words = (text, size, x, y, pad = 0) => {
      const [, m] = paper(1, 1)
      m.font = `600 ${size}px BC`
      const w = Math.ceil(m.measureText(text).width / 2) * 2 + 4, h = Math.ceil(size * 0.8)
      const draw = (p) => (g) => {
        g.font = `600 ${size}px BC`
        g.textAlign = 'center'
        if (p) { g.lineWidth = p * 2 - 2; g.strokeText(text, w / 2 + p, size * 0.74 + p) }
        g.fillText(text, w / 2 + p, size * 0.74 + p)
      }
      assets[text] = a4(w, h, draw(0))
      if (pad) assets[text + ' outline'] = a4(w + 2 * pad, h + 2 * pad, draw(pad))
      return { image: text, x: Math.round(x - w / 2), y: Math.round(y - h / 2),
        ...(pad ? { outline: { image: text + ' outline', pad, color: pair('#000000') } } : {}) }
    }
    const digits = (size, y, pad) => {
      const id = `digits ${size}`, chars = [...'0123456789-'], [, m] = paper(1, 1)
      m.font = `600 ${size}px BC`
      const cell = Math.ceil(m.measureText('0').width) + 2, h = Math.ceil(size * 0.8)
      for (const p of [0, pad]) {
        const w = cell + 2 * p, glyphs = Object.fromEntries(chars.map((c, i) => [c, [i * w, w]]))
        assets[p ? id + ' outline' : id] = a4(w * chars.length, h + 2 * p, (g) => {
          g.font = `600 ${size}px BC`
          g.textAlign = 'center'
          chars.forEach((c, i) => {
            if (p) { g.lineWidth = p * 2 - 2; g.strokeText(c, i * w + w / 2, size * 0.74 + p) }
            g.fillText(c, i * w + w / 2, size * 0.74 + p)
          })
        }, { glyphs })
      }
      return { font: id, x: 240, y: Math.round(y - h / 2), align: 'center', decimals: 0, maxChars: 3, zones: [], color: pair('#FFFFFF', '#E0A080'),
        outline: { font: id + ' outline', pad, color: pair('#000000') } }
    }
    const base = build({ assets, part, words, digits, backgrounds })
    return { name, assets, layout: { name, screen: { w: 480, h: 480 }, background: { day: 'bg', ...base }, backgrounds: backgrounds.map((b) => ({ channel: 'r', ...b })),
      channels: { r: { source, scale, offset } }, elements } }
  }

  const coolant = face('Test coolant', 'coolant_temp', 1.8, 32, ({ assets, part, words, digits, backgrounds }) => {
    assets.bg = plain('#000000')
    assets.cold = i4(480, 480, 1, 1, (g) => { g.fillStyle = '#041A3A'; g.fillRect(0, 0, 480, 480) }, true)
    assets.hot = i4(480, 480, 1, 1, (g) => { g.fillStyle = '#460600'; g.fillRect(0, 0, 480, 480) }, true)
    backgrounds.push({ image: 'cold', show: { to: 135, gap: 2 } }, { image: 'hot', show: { from: 234, gap: 2 } })
    assets.flake = i4(120, 120, 12, 2, (g, f) => flake(g, 120, 120, 104, f * Math.PI / 36, 'rgb(190,232,255)', 0))
    assets.melting = i4(120, 160, 8, 2, (g, f) => {
      const m = (f + 0.5) / 8, k = 1 - m * m
      flake(g, 120, 120, 104 * (0.2 + 0.8 * k), 0.3, `rgb(${190 - 120 * m},${232 - 72 * m},255)`, m)
      g.fillStyle = '#58B4FF'
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(70 + i * 34, 190 + ((i * 37 + f * 43) % 90), 8, 0, 7); g.fill() }
    })
    assets.small = i4(80, 100, 8, 1, (g, f) => fire(g, 40, 90, 0.33, f / 12))
    assets.camp = i4(120, 142, 12, 2, (g, f) => fire(g, 120, 262, 0.9, f / 12))
    assets.big = i4(120, 120, 8, 4, (g, f) => {
      const t = f / 10
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#B81400' : '#E8260C'; tongue(g, i * 60, 500, 62, 260 + R(i, 6) * 190, t * 1.5, i * 1.7) }
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#FF5A00' : '#FF7A00'; tongue(g, 30 + i * 60, 500, 44, 150 + R(i, 8) * 150, t * 1.7, i * 2.3) }
      fire(g, 240, 338, 1.3, t * 1.8)
    })
    part('particles', { motion: 'fall', count: 16, color: pair('#BFE6FF', '#5A7A98'), show: { to: 135, gap: 2 } })
    part('sprite', { image: 'flake', x: 120, y: 70, scale: 2, fps: 6, show: { to: 105, gap: 2 } })
    part('sprite', { image: 'melting', x: 120, y: 70, scale: 2, frameBy: { from: 105, to: 170 }, show: { from: 105, to: 170, gap: 2 } })
    part('sprite', { image: 'small', x: 200, y: 226, fps: 12, show: { from: 170, to: 186, gap: 2 } })
    part('sprite', { image: 'camp', x: 120, y: 50, scale: 2, fps: 12, show: { from: 186, to: 234, gap: 2 } })
    part('sprite', { image: 'big', x: 0, y: 0, scale: 4, fps: 10, show: { from: 234, gap: 2 } })
    part('particles', { motion: 'burst', count: 24, color: pair('#FFC81E'), show: { from: 234, gap: 2 } })
    part('number', digits(112, 392, 10))
    const label = (text, color, show) => part('alert', { ...words(text, 28, 240, 452), color, above: -1e9, show })
    label('COLD', pair('#9CC8E8'), { to: 150, gap: 2 })
    label('WARMING UP', pair('#9CC8E8'), { from: 150, to: 185, gap: 2 })
    label('READY', pair('#FFC81E'), { from: 185, to: 226, gap: 2 })
    part('alert', { ...words('HIGH', 64, 240, 64, 8), color: pair('#FFFFFF'), above: 230, clearBelow: 226, flash: 2 })
  })

  const fuel = face('Test fuel', 'fuel_level', 1, 0, ({ assets, part, words, digits, backgrounds }) => {
    assets.bg = plain('#0A0A0C')
    const lights = (g, on) => {
      for (const w of [0, 164]) {
        if (on) { g.fillStyle = '#E08820'; g.beginPath(); g.arc(w + 13, 14, 12, 0, 7); g.fill() }
        g.fillStyle = on ? '#FFE070' : '#7A3A08'
        g.fillRect(w + 10, 8, 7, 12)
      }
    }
    assets.desert = i4(480, 480, 1, 1, (g) => { desert(g, 0); car(g, 352, 368, 0.5) }, true)
    backgrounds.push({ image: 'desert', show: { to: 4, gap: 0.5 } })
    assets.runner = i4(110, 120, 8, 1, (g, f) => runner(g, 50, 116, f * 2 * Math.PI / 9 / 8))
    assets.lights = i4(190, 28, 2, 1, (g, f) => lights(g, f === 0))
    part('fill', { min: 0, max: 100, top: 10, bottom: 470, wave: 9, bubbles: 14, color: pair('#F09A10', '#8A5004'),
      zones: [{ from: -1e9, to: 12, color: pair('#D42A1C', '#8A1008') }], show: { from: 4, gap: 0.5 } })
    part('sprite', { image: 'lights', x: 254, y: 319, fps: 2, show: { to: 4, gap: 0.5 } })
    part('sprite', { image: 'runner', x: -10, y: 280, fps: 12, travel: { x: 166, y: 280, seconds: 8 }, show: { to: 4, gap: 0.5 } })
    part('number', { ...digits(170, 240, 10), show: { from: 4, gap: 0.5 } })
    part('number', { ...digits(118, 100, 9), show: { to: 4, gap: 0.5 } })
    part('nodata', { ...words('NO DATA', 60, 240, 240), color: pair('#FF3B30') })
    part('alert', { ...words('FUEL', 40, 240, 128, 6), color: pair('#FFFFFF'), above: -1e9, show: { from: 4, gap: 0.5 } })
    part('alert', { ...words('LOW', 56, 240, 356, 7), color: pair('#FFFFFF'), below: 12, clearAbove: 13, flash: 2, show: { from: 4, gap: 0.5 } })
    part('alert', { ...words('EMPTY', 44, 240, 184, 6), color: pair('#FFFFFF'), below: 0.5, clearAbove: 1, flash: 2, show: { to: 4, gap: 0.5 } })
  })

  // Umbrellas. The art is drawn once in stand-in colors, and each stage gives them real ones.
  const K = { a: '#FF0000', b: '#00FF00', line: '#000000', tip: '#0000FF', ink: '#FFFF00', edge: '#FF00FF', hot: '#00FFFF' }, keys = Object.values(K)
  const stage = {
    cold: [null, '#2E7FD0', '#2468B0', '#0A0E16', '#D9DEE4', '#FFFFFF', '#0A0E16', '#FFFFFF'],
    normal: [null, '#F2E6C8', '#DCCBA0', '#0A0E16', '#D9DEE4', '#14202E', '#F2E6C8', '#B80018'],
    hot: [null, '#E23A2C', '#BE2A20', '#0A0E16', '#D9DEE4', '#FFFFFF', '#0A0E16', '#FFFFFF'],
  }
  const stages = [{ from: 170, to: 230, gap: 2, colors: lists(stage.normal) }, { from: 230, gap: 2, colors: lists(stage.hot) }]
  const umbrellaFace = (name, build) => face(name, 'coolant_temp', 1.8, 32, (kit) => {
    const { assets, part, words, digits } = kit
    assets.bg = { ...flat(480, 480, ['#000000'], (g) => g.fillRect(0, 0, 480, 480), true), colors: lists(['#0A162C']) }
    kit.after = () => {
      part('number', { ...digits(76, 428, 7), zones: [{ from: 230, to: 1e9, color: pair('#FF5A48') }] })
      part('nodata', { ...words('NO DATA', 50, 240, 250), color: pair('#FF5A48') })
    }
    return { channel: 'r', looks: [{ from: 230, gap: 2, colors: lists(['#1E242E']) }], ...build(kit) }
  })
  const handle = (up, down, radius, draw) => {
    const x = radius + 14, w = 3 * radius + 40, h = up + down + 12
    return { image: { ...i4(w, h, 1, 1, (g) => { g.translate(x, up + 6); draw(g) }) }, pivot: { x, y: up + 6 } }
  }
  const pointer = (kit, id, h, dial) => { kit.assets[id] = h.image; kit.part('pointer', { image: id, cx: 240, cy: 240, pivot: h.pivot, ...dial }) }

  const side = umbrellaFace('Test umbrella side', (kit) => {
    kit.assets.dome = { ...flat(456, 262, keys, (g) => {
      g.translate(-12, -4)
      g.lineJoin = g.lineCap = 'round'
      for (let i = 0; i < U.MA; i++) {
        const [x0, y0] = U.tipA(i), [x1, y1] = U.tipA(i + 1)
        g.beginPath(); g.moveTo(240, 22); U.ribA(g, i); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 24, x1, y1); U.ribA(g, i + 1, 1); g.closePath()
        g.fillStyle = i % 2 ? K.b : K.a; g.fill(); g.strokeStyle = K.line; g.lineWidth = 3; g.stroke()
      }
      g.strokeStyle = K.tip; g.lineWidth = 7; g.beginPath(); g.moveTo(240, 20); g.lineTo(240, 8); g.stroke()
      for (const n of U.VAL) { const q = U.angA(n); U.text(g, n, 240 + Math.sin(q) * 174, 246 - Math.cos(q) * 174, 42, n >= 230 ? K.hot : K.ink, 8, K.edge) }
    }), colors: lists(stage.cold) }
    kit.part('particles', { motion: 'rain', count: 48, color: pair('#9CD0F8', '#4A6478'), show: { from: 230, gap: 2 } })
    kit.part('sprite', { image: 'dome', x: 12, y: 4, looks: stages })
    pointer(kit, 'handle', handle(132, 142, 16, (g) => { g.translate(-240, -240); U.needle(g, 0, 104, 138, 16) }), { min: 130, max: 270, startDeg: -177.5, sweepDeg: 175 })
    kit.after()
    kit.part('alert', { ...kit.words('HIGH', 50, 360, 338, 6), color: pair('#FF5A48'), above: 230, clearBelow: 228, flash: 2 })
  })

  const above = umbrellaFace('Test umbrella above', (kit) => {
    kit.assets.bg = i4(480, 480, 1, 1, (g) => {
      const real = g.lineTo  // the mockup draws the needle and number too, so keep only the panels
      const stop = new Error('panels done')
      g.translate = () => { throw stop }
      try { U.drawC(g, 0, 0) } catch (e) { if (e !== stop) throw e }
      g.lineTo = real
    }, true)
    pointer(kit, 'handle', handle(136, 78, 14, (g) => { g.translate(-240, -240); U.needle(g, 0, 108, 74, 14) }), { min: 110, max: 290, startDeg: -225, sweepDeg: 270 })
    kit.part('particles', { motion: 'ripple', count: 10, color: pair('#CDEBFF', '#6A7E8C'), show: { from: 230, gap: 2 } })
    kit.after()
    kit.part('alert', { ...kit.words('HIGH', 42, 240, 340, 6), color: pair('#FF5A48'), above: 230, clearBelow: 228, flash: 2 })
    return { looks: undefined }
  })

  const turning = umbrellaFace('Test umbrella turning', (kit) => {
    const dial = { min: 120, max: 280, startDeg: -190, sweepDeg: 200 }
    kit.assets.canopy = { ...flat(340, 152, keys, (g) => {
      g.translate(170, 240)
      g.lineJoin = g.lineCap = 'round'
      for (let i = 0; i < U.M; i++) {
        const [x0, y0] = U.tipB(i), [x1, y1] = U.tipB(i + 1)
        g.beginPath(); g.moveTo(0, -222); U.ribB(g, i); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 20, x1, y1); U.ribB(g, i + 1, 1); g.closePath()
        g.fillStyle = i % 2 ? K.b : K.a; g.fill(); g.strokeStyle = K.line; g.lineWidth = 3; g.stroke()
      }
      g.strokeStyle = K.tip; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -222); g.lineTo(0, -234); g.stroke()
    }), colors: lists(stage.cold) }
    kit.assets.numbers = { ...flat(480, 320, keys, (g) => {
      for (const n of U.NUM) { const q = U.angB(n); U.text(g, n, 240 + Math.sin(q) * 156, 240 - Math.cos(q) * 156, 46, n >= 230 ? K.hot : K.ink, 7, K.edge) }
    }), colors: lists(stage.cold) }
    kit.part('particles', { motion: 'rain', count: 48, color: pair('#9CD0F8', '#4A6478'), show: { from: 230, gap: 2 } })
    pointer(kit, 'handle', handle(116, 112, 15, (g) => U.handle(g, -110, 108, 15)), dial)
    kit.part('pointer', { image: 'canopy', cx: 240, cy: 240, pivot: { x: 170, y: 240 }, ...dial, looks: stages, reveal: { image: 'numbers', x: 0, y: 0, looks: stages } })
    kit.after()
    kit.part('alert', { ...kit.words('HIGH', 54, 110, 196, 6), color: pair('#FF5A48'), above: 230, clearBelow: 228, flash: 2 })
  })
  // The heaviest face people can make in the app: every pixel of a full-screen animation
  // moves, with the dial as a second full-screen picture on top.
  const heavy = face('Test full screen', 'rpm', 1, 0, ({ assets, part, digits }) => {
    assets.bg = { ...flat(480, 480, ['#000000'], (g) => g.fillRect(0, 0, 480, 480), true), colors: lists(['#101018']) }
    const shades = ['#1B2A6B', '#2E4BB5', '#5B3FA8', '#A83F8E', '#D9524A', '#F08A2C']
    // Twelve frames turn it by six stripes, which is where it starts again.
    const frames = Array.from({ length: 12 }, (_, f) => flat(240, 240, shades, (g) => {
      g.translate(120, 120)
      g.rotate(f * Math.PI / 24)
      g.translate(-120, -120)
      for (let i = 0; i < 24; i++) {
        g.fillStyle = shades[i % 6]
        g.beginPath()
        for (const [turn, way] of [[0, 1], [1, -1]])
          for (let k = 0; k <= 40; k++) {
            const d = (way > 0 ? k : 40 - k) * 4.4, a = (i + turn) * Math.PI / 12 + d * 0.012
            g.lineTo(120 + Math.cos(a) * d, 120 + Math.sin(a) * d)
          }
        g.fill()
      }
    }, true))
    assets.swirl = { ...frames[0], frames: 12, bytes: frames.flatMap((f) => f.bytes), colors: lists(shades) }
    assets.dial = { ...flat(480, 480, ['#FFFFFF', '#000000'], (g) => {
      for (let i = 0; i <= 40; i++) {
        const a = (135 + i * 6.75) * Math.PI / 180, major = i % 5 === 0
        for (const [color, extra] of [['#000000', 6], ['#FFFFFF', 0]]) {
          g.strokeStyle = color
          g.lineWidth = (major ? 6 : 3) + extra
          g.beginPath()
          g.moveTo(240 + Math.cos(a) * ((major ? 190 : 206) - extra / 2), 240 + Math.sin(a) * ((major ? 190 : 206) - extra / 2))
          g.lineTo(240 + Math.cos(a) * (226 + extra / 2), 240 + Math.sin(a) * (226 + extra / 2))
          g.stroke()
        }
      }
    }), colors: lists([null, '#FFFFFF', '#000000']) }
    part('sprite', { image: 'swirl', x: 0, y: 0, scale: 2, fps: 10 })
    part('sprite', { image: 'dial', x: 0, y: 0 })
    part('needle', { cx: 240, cy: 240, min: 0, max: 8000, startDeg: 135, sweepDeg: 270, tail: 34, length: 188, baseWidth: 14, tipWidth: 4,
      color: pair('#FFFFFF'), zones: [], cap: { r: 24, color: pair('#FFFFFF'), inner: { r: 20, color: pair('#101018') } } })
    part('number', { ...digits(76, 350, 7), maxChars: 4 })
  })
  return { test_full_screen: heavy, test_coolant: coolant, test_fuel: fuel, test_umbrella_side: side, test_umbrella_above: above, test_umbrella_turning: turning }
})
await browser.close()

for (const [id, f] of Object.entries(faces)) {
  let offset = 0
  const assets = {}, parts = []
  for (const [name, { bytes, ...rest }] of Object.entries(f.assets)) {
    assets[name] = { ...rest, offset, length: bytes.length }
    const b = Buffer.alloc(Math.ceil(bytes.length / 4) * 4)
    b.set(bytes)
    parts.push(b)
    offset += b.length
  }
  const text = Buffer.from(JSON.stringify({ ...f.layout, assets }))
  const start = Math.ceil((32 + text.length) / 4) * 4, file = Buffer.alloc(start + offset)
  text.copy(file, 32)
  Buffer.concat(parts).copy(file, start)
  file.write('DGF1')
  file.writeUInt16LE(1, 4)
  file.writeUInt16LE(32, 6)
  for (const [at, v] of [[8, file.length], [16, 32], [20, text.length], [24, start], [28, offset]]) file.writeUInt32LE(v, at)
  file.writeUInt32LE(crc32(file.subarray(32)), 12)
  writeFileSync(at(`../faces/${id}.dgf`), file)
  console.log(id, file.length)
}
