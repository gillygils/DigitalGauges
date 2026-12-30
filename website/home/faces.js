// Every ready-made face in the app's gallery, live. New faces in the app show up here after a build.
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { GALLERY } from '../../app/src/gauge/gallery.ts'
import { activeReadings } from '../../app/src/gauge/scene.ts'
import { SOURCES, getSource, nameInText } from '../../app/src/gauge/sources.ts'
import { Gauge, REST, calm, inView } from './gauge.js'

const $ = (id) => document.getElementById(id)
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))

const faces = GALLERY.flatMap((c) => c.faces.map((f) => ({ c, f, id: `${c.id}-${f.id}` })))
$('count').textContent = faces.length
let source = 'boost', theme = 'day', at = 0, move = 50

for (const s of SOURCES) $('reading').add(new Option(s.name, s.id))
for (const c of GALLERY) {
  const set = document.createElement('section'); set.className = 'set'; set.style.padding = 0
  set.innerHTML = `<h2>${c.name}</h2><p>${c.about.replace(' Change any of them after adding.', '')}</p><ul></ul>`
  for (const x of faces.filter((x) => x.c === c)) {
    const li = document.createElement('li'), b = document.createElement('button'), canvas = document.createElement('canvas')
    canvas.dataset.face = x.id; canvas.setAttribute('aria-hidden', true)
    b.append(canvas, x.f.name); b.setAttribute('aria-label', `${c.name}, ${x.f.name}`)
    b.onclick = () => show(faces.indexOf(x))
    li.append(b); set.lastChild.append(li)
    x.button = b; x.gauge = new Gauge(canvas, x.f.build(source))
  }
  $('list').append(set)
}

const big = new Gauge($('big'), faces[0].f.build(source))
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
const list = (names) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

function show(i, quiet) {
  at = (i + faces.length) % faces.length
  const { c, f, id } = faces[at], scene = f.build(source)
  big.theme = theme; big.use(scene); big.started = calm ? -1e9 : performance.now()
  move = 50; $('move').value = 50
  $('name').textContent = f.name
  const names = [...new Set(activeReadings(scene).map((r) => nameInText(getSource(r.source))))]
  $('shows').textContent = c.anyReading ? `${c.name}. Works with any reading.` : `Shows ${list(names)}.`
  $('big').setAttribute('aria-label', `${c.name}, ${f.name}`)
  $('reading').disabled = !c.anyReading; $('reading').style.visibility = c.anyReading ? '' : 'hidden'
  faces.forEach((x, k) => x.button.setAttribute('aria-pressed', k === at))
  wear(scene)
  if (!quiet) try { history.replaceState(null, '', `#${id}`) } catch { /* the address is only a convenience */ }
}
function rebuild() { for (const x of faces) { x.gauge.theme = theme; x.gauge.use(x.f.build(source)) } show(at, true) }

$('prev').onclick = () => show(at - 1)
$('next').onclick = () => show(at + 1)
$('reading').onchange = (e) => { source = e.target.value; rebuild() }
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
