// Live gauges for the home page, drawn by the app's own code, so they always match the product.
import { exampleBands } from '../../app/src/gauge/bands.ts'
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { GALLERY, colorSet } from '../../app/src/gauge/gallery.ts'
import { buildLayout } from '../../app/src/gauge/layout.ts'
import { drawFace, drawLive, drawStatics } from '../../app/src/gauge/render.ts'
import { defaultReading, defaultScene } from '../../app/src/gauge/scene.ts'

import { blue, parts } from './custom-face.js'
import { Gauge, REST, calm, clamp, ease, inView } from './gauge.js'

const pick = (path) => { const [c, f, source] = path.split('/'); return GALLERY.find((x) => x.id === c).faces.find((x) => x.id === f).build(source) }

// Canvases do not wait for fonts, so load them first.
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))
for (const c of document.querySelectorAll('canvas[data-face]')) new Gauge(c, pick(c.dataset.face), c.dataset.theme)

// ---------------------------------------------------------------- "Make it yours": one gauge, changed a step at a time
const look = (style, bar, font, colors) => ({ ...defaultScene(), style, colors: colorSet(colors), single: { ...defaultReading('boost'), bar, font } })
const steps = [look('analog', 'solid', 'Barlow Condensed', 'black'), look('digital', 'solid', 'Barlow Condensed', 'black'), look('digital', 'segments', 'Barlow Condensed', 'black'),
  look('digital', 'segments', 'Racing Sans One', 'black'), look('digital', 'segments', 'Racing Sans One', 'cream')]
const make = document.querySelector('.make'), made = new Gauge(document.getElementById('made'), steps[0]), rows = [...document.querySelectorAll('.steps li')]
let step = 0

// ---------------------------------------------------------------- the editor: parts move aside, then a picture goes behind
const own = document.querySelector('.own'), ownCanvas = document.getElementById('own-face'), ownRows = own.querySelectorAll('li'), withLogo = own.querySelector('.with-logo')
const logo = new Image(); logo.src = 'logo-face.jpg'; await logo.decode().catch(() => {})
const sheet = document.createElement('canvas')
let ownLast = ''
function drawOwn(p) {
  const moved = ease(clamp((p - 0.08) / 0.36)), shown = ease(clamp((p - 0.54) / 0.24))
  ownRows[0].classList.toggle('on', p > 0.08); ownRows[1].classList.toggle('on', p > 0.54)
  withLogo.style.opacity = shown
  const size = Math.min(1000, Math.round(ownCanvas.clientWidth * Math.min(devicePixelRatio, 2))), now = `${size} ${moved.toFixed(3)} ${shown.toFixed(3)}`
  if (!size || now === ownLast) return
  ownLast = now
  const base = defaultScene(), scene = { ...base, kind: 'custom', custom: { readings: [base.single], items: parts(moved) }, imageDim: 0 }
  const layout = buildLayout(scene), frames = [{ shown: 12, value: 12, alerts: { high: false, low: false } }]
  const paint = (canvas, colors, image) => {
    if (canvas.width !== size) canvas.width = canvas.height = size
    const c = canvas.getContext('2d'), s = { ...scene, colors }; c.setTransform(size / 480, 0, 0, size / 480, 0, 0)
    drawFace(c, s, 'day', image); drawStatics(c, layout, colors.day, 'day'); drawLive(c, layout, colors.day, 'day', frames)
    return c
  }
  const c = paint(ownCanvas, base.colors, null)
  if (shown) { paint(sheet, blue(base.colors), logo.naturalWidth ? logo : null); c.globalAlpha = shown; c.drawImage(sheet, 0, 0, 480, 480); c.globalAlpha = 1 }
}

// ---------------------------------------------------------------- day and night
const dayNight = document.querySelector('.daynight'), night = document.querySelector('.night')
const day = new Gauge(document.getElementById('day'), pick('tach/dial')), dark = new Gauge(document.getElementById('dark'), pick('tach/dial'), 'night')

// ---------------------------------------------------------------- warnings follow the scroll
const afr = pick('digital/solid/lambda'); afr.single.bands = exampleBands(afr.single)
const warn = document.querySelector('.warn')
const warnings = [['high', pick('digital/solid/boost'), 'boost', 4, 26], ['low', pick('digital/solid/oil_pressure'), 'oil_pressure', 62, 9], ['ranges', afr, 'lambda', 10.6, 18.2]]
  .map(([id, scene, source, from, to]) => ({ g: new Gauge(document.getElementById(id), scene), source, from, to }))

/** 0 when the top of a tall section reaches the top of the screen, 1 when its end does. */
const through = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)) }
const near = (el) => { const r = el.getBoundingClientRect(); return r.bottom > -100 && r.top < innerHeight + 100 }
const lines = document.querySelectorAll('.row')

/** Follows a value without ever passing it, so the jumps of a mouse wheel become one smooth move. */
const held = {}
const smooth = (id, goal, dt) => (held[id] = calm || !(id in held) || Math.abs(goal - held[id]) < 0.0005 ? goal : held[id] + (goal - held[id]) * (1 - Math.exp(-dt / 130)))

let rev = 0, lastY = scrollY, before = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.max(1, now - before); before = now
  // Scrolling is the gas pedal: quick up, slow to settle.
  const speed = clamp(Math.abs(scrollY - lastY) / dt / 2.2); lastY = scrollY
  rev += (speed - rev) * (1 - Math.exp(-dt / (speed > rev ? 90 : 420)))
  if (calm || rev < 0.002) rev = 0
  for (const g of inView) g.sweep(now, REST, g.rev ? rev : 0)

  if (!calm && scrollY < innerHeight * 1.6) lines.forEach((el, i) => { el.style.transform = `translateX(${(i ? 1 : -1) * scrollY * 0.16}px)` })

  if (near(make)) {
    const n = Math.min(steps.length - 1, Math.floor(through(make) * steps.length * 0.999))
    if (n !== step) { step = n; made.use(steps[n]) }
    rows.forEach((li, i) => li.classList.toggle('on', i < step))
    // The reading runs one way only: down as you scroll down.
    made.draw({ boost: 21 - smooth('make', through(make), dt) * 24 })
  }
  if (near(own)) drawOwn(smooth('own', through(own), dt))
  if (near(dayNight)) {
    const p = ease(clamp((smooth('night', through(dayNight), dt) - 0.18) / 0.6))
    night.style.clipPath = `inset(0 0 0 ${(1 - p) * 100}%)`
    const values = { rpm: 2400 + p * 2600, speed: 34 + p * 31 }
    day.draw(values); dark.draw(values)
  }
  if (near(warn)) {
    const r = warn.getBoundingClientRect(), p = ease(clamp((innerHeight - r.top) / (innerHeight * 0.55 + r.height * 0.5) - 0.12))
    const q = smooth('warn', p, dt)
    for (const w of warnings) w.g.draw({ [w.source]: w.from + (w.to - w.from) * q })
  }
}
requestAnimationFrame(frame)
