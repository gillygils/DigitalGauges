// The bar at the top stays in view and takes the color of the section under it, so it never looks stuck on.
const nav = document.querySelector('nav'), menu = nav.querySelector('.menu'), root = document.documentElement
const own = document.querySelector('.stage')     // the Faces page colors its bar itself
const phone = matchMedia('(max-width: 760px)')

function open(on) { nav.classList.toggle('open', on); menu.setAttribute('aria-expanded', on) }
menu.onclick = () => open(!nav.classList.contains('open'))
nav.querySelector('.links').onclick = () => open(false)
addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { open(false); menu.focus() } })
addEventListener('pointerdown', (e) => { if (!nav.contains(e.target)) open(false) })

// On the home page, night crosses the bar too: a dark copy of it lies on top, cut at the same edge as the section below.
const dayNight = document.querySelector('.daynight'), copy = dayNight && nav.cloneNode(true)
if (copy) {
  copy.classList.add('light', 'nightbar'); copy.inert = true; copy.setAttribute('aria-hidden', true); copy.hidden = true
  for (const x of copy.querySelectorAll('[id]')) x.removeAttribute('id')
  nav.after(copy)
}

const clear = (c) => c === 'transparent' || /^rgba\(.*, 0\)$/.test(c)
let last = scrollY, was = ''
function look() {
  requestAnimationFrame(look)
  if (!own) {
    // The part of the page right below the bar. What is clipped away does not count, so night takes over when it gets there.
    let el = document.elementsFromPoint(innerWidth / 2, nav.offsetHeight + 2).find((x) => !nav.contains(x) && !copy?.contains(x))?.closest('.side, section, header, footer, body') ?? document.body
    if (copy) {
      const inside = dayNight.contains(el) && !nav.classList.contains('open')
      copy.hidden = !inside
      // Under the copy, the bar stays day until night covers all of it.
      if (inside && parseFloat(root.style.getPropertyValue('--night') || 100) > 0) el = dayNight
    }
    while (el !== document.body && clear(getComputedStyle(el).backgroundColor)) el = el.parentElement.closest('.side, section, header, footer, body')
    const { backgroundColor, color } = getComputedStyle(el), now = backgroundColor + color
    if (now !== was) { was = now; nav.style.background = backgroundColor; nav.style.color = color; nav.classList.toggle('light', color === 'rgb(255, 255, 255)') }
  } else {
    nav.classList.toggle('light', getComputedStyle(root).getPropertyValue('--on').trim() === '#fff')
    // On a phone, the big gauge needs the room: the bar leaves on the way down and is back at the first move up.
    if (Math.abs(scrollY - last) > 6) { root.classList.toggle('tuck', phone.matches && scrollY > last && scrollY > 120 && !nav.classList.contains('open')); last = scrollY }
  }
}
requestAnimationFrame(look)
