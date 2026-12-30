// Every ready-made face in the app's gallery, live. New faces in the app show up here after a build.
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { GALLERY } from '../../app/src/gauge/gallery.ts'
import { activeReadings } from '../../app/src/gauge/scene.ts'
import { SOURCES, getSource, nameInText } from '../../app/src/gauge/sources.ts'
import { Gauge, REST, calm, inView } from './gauge.js'
import { fill, withReadings } from './picks.js'

const $ = (id) => document.getElementById(id)
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))

/** Animated faces are made for one reading, so that one stays. */
const fixed = (x) => x.c.id === 'animated'
/** The readings on offer. Fuel level is not in the published app yet. */
const OFFERED = SOURCES.filter((s) => s.id !== 'fuel_level')
const collections = [...GALLERY].sort((a, b) => (b.id === 'animated') - (a.id === 'animated'))
const faces = collections.flatMap((c) => c.faces.map((f) => ({ c, f, id: `${c.id}-${f.id}` })))
$('count').textContent = faces.length
/** What the person chose for the first, second, third and fourth place. It stays when they look at another face. */
let picked = [null, null, null, null]
let theme = 'day', at = 0, move = 50

/** Faces named after their readings are called by their look once they show something else. */
const LOOKS = { 'pair-boost-afr': 'Solid', 'pair-oil-water': 'Segments', 'pair-fuel-volts': 'Fine Lines' }
const nameOf = (x) => (LOOKS[x.id] && picked.some(Boolean) ? LOOKS[x.id] : x.f.name)
const build = (x) => {
  if (fixed(x)) return x.f.build('boost')
  const scene = x.f.build('boost'), sources = fill(activeReadings(scene).map((r) => r.source), picked)
  return x.c.anyReading ? x.f.build(sources[0]) : withReadings(scene, sources, x.id)
}
for (const c of collections) {
  const set = document.createElement('section'); set.className = 'set'; set.style.padding = 0
  set.innerHTML = `<h2>${c.name}</h2><p>${c.about.replace(' Change any of them after adding.', '')}${c.id === 'animated' ? ' Coming to the app soon.' : ''}</p><ul></ul>`
  for (const x of faces.filter((x) => x.c === c)) {
    const li = document.createElement('li'), b = document.createElement('button'), canvas = document.createElement('canvas')
    canvas.dataset.face = x.id; canvas.setAttribute('aria-hidden', true)
    b.append(canvas, nameOf(x)); b.setAttribute('aria-label', `${c.name}, ${nameOf(x)}`)
    b.onclick = () => show(faces.indexOf(x))
    li.append(b); set.lastChild.append(li)
    x.button = b; x.gauge = new Gauge(canvas, build(x))
  }
  $('list').append(set)
}

const big = new Gauge($('big'), build(faces[0]))
/** Black or white, whichever reads better on a color. */
const onColor = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000' : '#fff'
}
/** The page wears the chosen face's own color. A black, white or grey one falls back to another part's color. */
function wear(scene) {
  const day = scene.colors.day, own = (scene.custom?.items ?? []).map((i) => i.own?.day)
  const vivid = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) }
  const color = [day.live, ...own, day.warn].find((x) => x && vivid(x) > 90) ?? '#ff6e00'
  const root = document.documentElement.style, dark = theme === 'night'
  root.setProperty('--stage', dark ? '#000' : color); root.setProperty('--on', dark ? '#fff' : onColor(color))
  root.setProperty('--page', dark ? '#0d0d0e' : '#f4f4f0'); root.setProperty('--ink', dark ? '#f4f4f0' : '#101010')
}
/** One menu for every reading on the face. */
function choices(sources) {
  const box = $('picks')
  box.className = sources.length > 1 ? 'many' : ''
  while (box.children.length > sources.length) box.lastChild.remove()
  while (box.children.length < sources.length) {
    const i = box.children.length, menu = document.createElement('select')
    for (const s of OFFERED) menu.add(new Option(s.name, s.id))
    menu.setAttribute('aria-label', `Reading ${i + 1}`)
    menu.onchange = () => {
      // Taking a reading from another place gives that place the old one.
      const other = [...box.children].findIndex((m, k) => k !== i && m.value === menu.value)
      if (other >= 0) picked[other] = menu.dataset.was
      picked[i] = menu.value
      rebuild()
    }
    box.append(menu)
  }
  sources.forEach((s, i) => { box.children[i].value = box.children[i].dataset.was = s })
  $('original').hidden = !picked.some(Boolean)
}

function show(i, quiet) {
  at = (i + faces.length) % faces.length
  const { c, id } = faces[at], name = nameOf(faces[at]), scene = build(faces[at])
  big.theme = theme; big.use(scene); big.started = calm ? -1e9 : performance.now()
  move = 50; $('move').value = 50
  $('name').textContent = name
  $('shows').textContent = c.name
  const reads = activeReadings(scene).map((r) => r.source)
  $('made').textContent = fixed(faces[at]) ? `Made for ${nameInText(getSource(reads[0]))}. Move the slider to see it change.` : ''
  $('picks').hidden = fixed(faces[at])
  if (fixed(faces[at])) $('original').hidden = true
  else choices(reads)
  $('big').setAttribute('aria-label', `${c.name}, ${name}`)
  faces.forEach((x, k) => x.button.setAttribute('aria-pressed', k === at))
  wear(scene)
  if (!quiet) try { history.replaceState(null, '', `#${id}`) } catch { /* the address is only a convenience */ }
}
function rebuild() { for (const x of faces) { x.button.lastChild.textContent = nameOf(x); x.button.setAttribute('aria-label', `${x.c.name}, ${nameOf(x)}`); x.gauge.theme = theme; x.gauge.use(build(x)) } show(at, true) }

$('prev').onclick = () => show(at - 1)
$('next').onclick = () => show(at + 1)
$('original').onclick = () => { picked = picked.map(() => null); rebuild() }
for (const t of ['day', 'night']) $(t).onclick = () => { theme = t; for (const x of ['day', 'night']) $(x).setAttribute('aria-pressed', x === t); rebuild() }
$('move').oninput = (e) => { move = Number(e.target.value); big.started = -1e9 }

const wanted = () => faces.findIndex((x) => `#${x.id}` === location.hash)
addEventListener('hashchange', () => { if (wanted() >= 0) show(wanted(), true) })
show(Math.max(0, wanted()), true)

/** The slider's middle is the usual reading. Its ends are the lowest and highest. */
const moved = () => big.at((r, rest) => (move < 50 ? (rest * move) / 50 : rest + ((1 - rest) * (move - 50)) / 50))
function frame(now) {
  requestAnimationFrame(frame)
  for (const g of inView) g.sweep(now, REST)
  if (big.started < 0) big.draw(moved()); else big.sweep(now, REST)
}
requestAnimationFrame(frame)
