// The waitlist form, with a gauge that shows what the visitor would want.
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { GALLERY } from '../../app/src/gauge/gallery.ts'
import { SOURCES } from '../../app/src/gauge/sources.ts'
import { Gauge, REST, build, calm } from './gauge.js'

/** Where sign-ups go. The server in ../server puts it in the page. Without it the page says that nothing was sent, and keeps nothing. */
const ENDPOINT = document.querySelector('meta[name=waitlist]')?.content ?? ''
const post = async (data) => {
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}
let id

const $ = (id) => document.getElementById(id)
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))
const LOOK = { 'digital-solid': ['#ff6e00', '#000'], 'combo-cream': ['#8e1b12', '#fff'], 'digital-segments': ['#ffd028', '#000'], 'digital-fine': ['#30f090', '#000'], 'character-stripe': ['#38b6ff', '#000'] }
const faceOf = (id, source) => { const [c, f] = id.split('-'); return build(GALLERY.find((x) => x.id === c).faces.find((x) => x.id === f), [source]) }
let face = 'digital-solid', reading = 'boost', chose = false

for (const s of SOURCES) if (s.id in REST) $('reading').add(new Option(s.name, s.id))
const big = new Gauge($('big'), faceOf(face, reading))
const small = [...document.querySelectorAll('.pickface button')].map((b) => ({ b, g: new Gauge(b.firstChild, faceOf(b.dataset.face, reading)) }))
function show() {
  big.use(faceOf(face, reading)); big.started = calm ? -1e9 : performance.now()
  for (const { b, g } of small) { g.use(faceOf(b.dataset.face, reading)); b.setAttribute('aria-pressed', b.dataset.face === face) }
  const [stage, on] = LOOK[face], root = document.documentElement.style
  root.setProperty('--stage', stage); root.setProperty('--on', on)
}
for (const { b } of small) b.onclick = () => { face = b.dataset.face; chose = true; show() }
$('reading').onchange = (e) => { reading = e.target.value; chose = true; show() }
show()

$('form').onsubmit = async (e) => {
  e.preventDefault()
  const email = $('email'), say = $('say')
  email.value = email.value.trim()
  if (!email.checkValidity()) { say.textContent = 'Enter an email address, such as name@example.com.'; email.focus(); return }
  if (!ENDPOINT) { say.textContent = 'This is a preview. Nothing was sent or saved.'; return }
  $('send').disabled = true; say.textContent = ''
  try {
    const { website, other } = e.target.elements
    ;({ id } = await post({ email: email.value, website: website.value, other: other.checked, ...(chose ? { face, reading } : {}) }))
    $('form').hidden = true; $('done').hidden = false; $('done').focus()
    big.started = performance.now()
  } catch { say.textContent = 'That did not go through, so you are not on the list yet. Try again in a moment.' }
  $('send').disabled = false
}
$('more').onsubmit = async (e) => {
  e.preventDefault()
  const count = $('count').value, car = $('car').value.trim(), say = $('say-more')
  if (!count && !car) { say.textContent = 'Answer either one, or skip both. You are already on the list.'; return }
  $('send-more').disabled = true; say.textContent = ''
  try { await post({ id, count, car }); $('more').innerHTML = '<p>Thanks, that helps.</p>' } catch { say.textContent = 'Your answers did not go through. You are still on the list.'; $('send-more').disabled = false }
}
function frame(now) {
  requestAnimationFrame(frame)
  big.sweep(now, REST)
  for (const { g } of small) g.draw(g.at((r, rest) => rest))
}
requestAnimationFrame(frame)
