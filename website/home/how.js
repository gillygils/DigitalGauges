// The How it works page: a phone and a gauge that go through the steps together, and a wiring picture.
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { GALLERY, colorSet } from '../../app/src/gauge/gallery.ts'
import { Gauge, REST, build, calm, clamp, ease } from './gauge.js'

const $ = (id) => document.getElementById(id), all = (s) => [...document.querySelectorAll(s)]
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))
const face = (c, f, source) => build(GALLERY.find((x) => x.id === c).faces.find((x) => x.id === f), [source])
/** The face the phone's pictures show: Segments, changed to cream. */
const mine = () => ({ ...face('digital', 'segments'), colors: colorSet('cream') })
const start = (g) => { g.started = calm ? -1e9 : performance.now(); g.last = '' }

// ---------------------------------------------------------------- the four steps
const story = document.querySelector('.story'), pin = document.querySelector('.pin'), rows = all('.steps li'), screens = all('.phone img'), phone = document.querySelector('.phone')
const unit = new Gauge($('unit'), mine()), fly = new Gauge($('fly'), mine())
const COLORS = ['#ffd028', '#ff6e00', '#38b6ff', '#30f090']
let step = -1, live = false

/** Words on the gauge's own black screen. */
function say(lines) {
  const g = unit, size = Math.min(960, Math.round(g.canvas.clientWidth * Math.min(devicePixelRatio, 2))), id = `${size}${lines.join()}`
  if (g.last === id) return
  g.size = 0; g.last = id
  g.canvas.width = g.canvas.height = size
  const c = g.ctx; c.scale(size / 480, size / 480); c.fillStyle = '#000'; c.fillRect(0, 0, 480, 480)
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
  for (const [text, y, px] of lines) { c.font = `600 ${px}px "Barlow Condensed"`; c.fillText(text, 240, y) }
}
function tell(now) {
  const r = story.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight)) * 4
  const n = Math.min(3, Math.floor(p))
  if (n !== step) {
    step = n
    rows.forEach((x, i) => x.classList.toggle('on', i === n))
    document.documentElement.style.setProperty('--bg', COLORS[n])
  }
  // The last picture says the face has arrived, so it waits until it has.
  const t = p - 3, sent = t > 0.5, shot = n === 3 ? (sent ? 3 : 1) : n
  screens.forEach((x, i) => x.classList.toggle('on', i === shot))
  if (sent !== live) { live = sent; if (sent) start(unit) }
  if (n < 2) say([['Open the app', 212, 52], ['to set me up', 268, 52]])
  else if (n === 2) say([['Code', 176, 44], ['418206', 262, 128]])
  else if (!sent) say([])
  else unit.sweep(now, REST)

  const go = clamp((t - 0.06) / 0.4), f = $('fly')
  f.style.opacity = go > 0 && go < 1 ? Math.min(1, go * 8, (1 - go) * 8) : 0
  if (go > 0 && go < 1) {
    const at = pin.getBoundingClientRect(), a = phone.getBoundingClientRect(), b = unit.canvas.getBoundingClientRect(), e = ease(go), w = f.clientWidth
    const x = a.left + a.width / 2 + (b.left + b.width / 2 - a.left - a.width / 2) * e, y = a.top + a.height * 0.31 + (b.top + b.height / 2 - a.top - a.height * 0.31) * e - Math.sin(Math.PI * e) * 60
    f.style.transform = `translate(${x - at.left - w / 2}px,${y - at.top - w / 2}px) scale(${1 + e * 0.9})`
    fly.draw(REST)
  }
}

// ---------------------------------------------------------------- the wiring picture
const WAYS = {
  sensor: { color: '#b01408', scene: () => face('digital', 'solid'), text: 'Boost, oil pressure, fuel pressure and a wideband’s AFR come from sensors with a 0-5 V output, wired to the gauge. In the app you say which sensor it is, or what each voltage means.' },
  car: { color: '#1f6cd0', scene: () => face('tach', 'segments'), text: 'Speed, RPM and coolant can come from the car’s OBD2 plug, if your car offers them. The gauge only asks for current readings. It cannot clear codes or change anything in the car.' },
  power: { color: '#d86a00', scene: () => face('digital', 'solid', 'battery'), text: 'A fused 12 volt wire that is live with the key on. The gauge starts with the car and is fully off when the car is off.' },
}
const NODES = { // x, y, width, height, words. The board sits right behind the screen. The first set is for wide screens, the second for phones.
  wide: { size: [900, 520], sensor: [120, 80, 230, 104, 'Sensors', '0-5 V'], car: [120, 260, 230, 104, 'OBD2 plug', 'data only'], power: [120, 440, 230, 104, '12 V wire', 'on with the key'], board: [585, 260, 370, 236], label: [491, 252], gauge: [735, 260, 300] },
  tall: { size: [440, 660], sensor: [76, 60, 136, 100, 'Sensors', '0-5 V'], car: [220, 60, 136, 100, 'OBD2 plug', 'data only'], power: [364, 60, 136, 100, '12 V wire', 'with the key'], board: [220, 390, 270, 260], label: [220, 300], gauge: [220, 500, 290] },
}
const svg = document.querySelector('.plan svg'), fed = new Gauge($('fed'), WAYS.sensor.scene())
let way = 'sensor', shape = ''
function plan() {
  const kind = innerWidth > 760 ? 'wide' : 'tall'
  if (kind !== shape) {
    shape = kind
    const N = NODES[kind], [w, h] = N.size, [bx, by, bw, bh] = N.board, [lx, ly] = N.label, [gx, gy, gs] = N.gauge
    const path = (id) => {
      const [x, y, nw, nh] = N[id], i = ['sensor', 'car', 'power'].indexOf(id) - 1
      if (kind === 'wide') { const a = x + nw / 2, b = bx - bw / 2, m = (a + b) / 2, end = by + i * 50; return `M${a} ${y}C${m} ${y} ${m} ${end} ${b} ${end}` }
      const a = y + nh / 2, b = by - bh / 2, m = (a + b) / 2, end = bx + i * 60; return `M${x} ${a}C${x} ${m} ${end} ${m} ${end} ${b}`
    }
    const node = (id) => { const [x, y, nw, nh, a, b] = N[id]; return `<g class="node" data-node="${id}"><rect x="${x - nw / 2}" y="${y - nh / 2}" width="${nw}" height="${nh}" rx="8"/><text x="${x}" y="${y - 4}">${a}</text><text class="sm" x="${x}" y="${y + 24}">${b}</text></g>` }
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    svg.innerHTML = Object.keys(WAYS).map((id) => `<path class="wire" d="${path(id)}"/><path class="run" data-run="${id}" d="${path(id)}"/>`).join('') +
      `<g class="pcb"><rect x="${bx - bw / 2}" y="${by - bh / 2}" width="${bw}" height="${bh}" rx="10"/>${[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => `<circle cx="${bx + i * (bw / 2 - 16)}" cy="${by + j * (bh / 2 - 16)}" r="6"/>`).join('')}<text x="${lx}" y="${ly}">Circuit board</text><text class="sm" x="${lx}" y="${ly + 27}">behind the screen</text></g>` +
      `<circle cx="${gx}" cy="${gy}" r="${gs / 2 + 9}" fill="#1a1a1a"/>` + Object.keys(WAYS).map(node).join('')
    const c = $('fed').style; c.left = `${(gx / w) * 100}%`; c.top = `${(gy / h) * 100}%`; c.width = `${(gs / w) * 100}%`
  }
  const { color, text } = WAYS[way]
  svg.style.setProperty('--c', color)
  for (const p of svg.querySelectorAll('.run')) { p.style.stroke = color; if (p.dataset.run) p.classList.toggle('on', p.dataset.run === way) }
  for (const g of svg.querySelectorAll('.node')) g.classList.toggle('on', g.dataset.node === way)
  for (const b of all('.ways button')) b.setAttribute('aria-pressed', b.dataset.way === way)
  $('says').textContent = text
}
for (const b of all('.ways button')) b.onclick = () => { way = b.dataset.way; fed.use(WAYS[way].scene()); start(fed); plan() }
addEventListener('resize', plan)
plan()

// ---------------------------------------------------------------- a sensor that comes and goes
const lost = new Gauge($('lost'), face('combo', 'white', 'oil_pressure'))
const near = (el) => { const r = el.getBoundingClientRect(); return r.bottom > -50 && r.top < innerHeight + 50 }
let met = false
function frame(now) {
  requestAnimationFrame(frame)
  if (near(story)) tell(now)
  if (near(fed.canvas)) { if (!met) { met = true; start(fed) } fed.sweep(now, REST) }
  if (near(lost.canvas)) {
    const t = (now / 1000) % 6
    lost.draw({ oil_pressure: calm || t > 3 ? null : 56 + Math.sin(t * 2.1) * 5 })
  }
}
requestAnimationFrame(frame)
