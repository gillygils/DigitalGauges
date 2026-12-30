// Scrolls through a circuit board in 3D. What it says and shows is in board-rgb.js.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { chapters, groups, lights, note, signals, solo } from './board-rgb.js'

const $ = (s) => document.querySelector(s)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const wide = () => innerWidth > 820
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t

// ---------------------------------------------------------------- the 3D file
async function load() {
  const packed = Uint8Array.from(atob($('#board').textContent.trim()), (c) => c.charCodeAt(0))
  $('#board').remove()
  const buf = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true)
  return { list: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf, at: 4 + n }
}

const LAYERS = { Board: 0, TopCopper: 1, TopSilkscreen: 2, BottomCopper: -1 }
/** Board mm to scene mm: the board lies flat, with its printed text facing the viewer. */
const place = (x, y, z) => [x - 40, z - 1.6, 50 - y]

function geometry(prims) {
  const count = prims.reduce((s, p) => s + p.index.length, 0), verts = prims.reduce((s, p) => s + p.pos.length, 0)
  const pos = new Float32Array(verts), index = new Uint32Array(count)
  let v = 0, i = 0
  for (const p of prims) { pos.set(p.pos, v); for (const x of p.index) index[i++] = x + v / 3; v += p.pos.length }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.computeVertexNormals()
  return g
}

function material([r, g, b], ref) {
  const hi = Math.max(r, g, b), grey = hi - Math.min(r, g, b) < 0.13
  if (ref === 'Board') return { color: new THREE.Color(0x0d1015), roughness: 0.55, metalness: 0 }
  if (ref in LAYERS && ref !== 'TopSilkscreen') return { color: new THREE.Color(0x1c232d), roughness: 0.5, metalness: 0.25 }
  if (ref === 'TopSilkscreen') return { color: new THREE.Color(0xe8edf2), roughness: 0.8, metalness: 0 }
  if (ref === 'U1' && r === 1 && g === 1 && b === 1) return { color: new THREE.Color(0xb9c0c8), roughness: 0.34, metalness: 0.85 }
  if (g === 1 && r < 0.3) return { color: new THREE.Color(0x2c8a4b), roughness: 0.5, metalness: 0 }
  if (r > 0.9 && g < 0.6 && b > 0.2 && b < 0.25) return { color: new THREE.Color(0xd8842f), roughness: 0.45, metalness: 0 }
  const metal = (grey && hi > 0.3 && hi < 0.9) || (r > 0.9 && g > 0.7 && b < 0.4 && b > 0.2)
  // Pure black hides every edge, so plastics get a little light.
  const color = new THREE.Color().setRGB(Math.max(r, 0.018), Math.max(g, 0.02), Math.max(b, 0.024))
  return { color, roughness: metal ? 0.28 : 0.5, metalness: metal ? 0.9 : 0 }
}

const groupOf = {}
for (const [id, g] of Object.entries(groups)) for (const ref of g.parts.split(' ')) groupOf[ref] = id

const { list, buf, at } = await load()
const scene = new THREE.Scene()
const board = new THREE.Group()
scene.add(board)
const parts = {}     // by ref: what moves
const mats = []      // every material, with the group it belongs to
{
  const waiting = {}
  for (const [ref, lo, hi, prims] of list) {
    const alone = ref in LAYERS || solo.includes(ref)
    const key = alone ? ref : `${groupOf[ref]}-small`
    const w = (waiting[key] ??= { group: groupOf[ref] ?? null, layer: LAYERS[ref], colors: new Map(), box: new THREE.Box3(), ref })
    for (const c of [lo, hi]) w.box.expandByPoint(new THREE.Vector3(...place(...c)))
    for (const [rgb, po, pn, io, n, big] of prims) {
      const q = new Uint16Array(buf, at + po, pn * 3), pos = new Float32Array(pn * 3)
      for (let i = 0; i < pn * 3; i += 3) {
        const p = place(...[0, 1, 2].map((k) => lo[k] + (q[i + k] / 65535) * (hi[k] - lo[k])))
        pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2]
      }
      const index = big ? new Uint32Array(buf, at + io, n) : new Uint16Array(buf, at + io, n)
      const k = rgb.join()
      if (!w.colors.has(k)) w.colors.set(k, { rgb, prims: [] })
      w.colors.get(k).prims.push({ pos, index })
    }
  }
  const shared = {}
  for (const [key, w] of Object.entries(waiting)) {
    const node = new THREE.Group()
    for (const [k, c] of w.colors) {
      const id = `${w.group ?? key}/${k}`
      if (!shared[id]) {
        const look = material(c.rgb, w.ref), m = new THREE.MeshStandardMaterial({ ...look, color: look.color.clone(), side: w.layer ? THREE.DoubleSide : THREE.FrontSide })
        shared[id] = m
        mats.push({ m, base: look.color, group: w.group, layer: w.layer })
      }
      node.add(new THREE.Mesh(geometry(c.prims), shared[id]))
    }
    // Copper and print lie on the board's surface. A hair of space stops them from flickering.
    const rest = w.layer === 2 ? 0.05 : w.layer === 1 ? 0.02 : w.layer === -1 ? -0.02 : 0
    parts[key] = { node, group: w.group, layer: w.layer, rest, mid: w.box.getCenter(new THREE.Vector3()), top: w.box.max.y, y: rest, box: w.box }
    board.add(node)
  }
}
const total = list.filter(([r]) => !(r in LAYERS)).length

// ---------------------------------------------------------------- light and camera
const canvas = $('#view')
let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }) }
catch (e) { $('#wait').textContent = 'This browser cannot show 3D.'; throw e }
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1
const pm = new THREE.PMREMGenerator(renderer)
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.5
const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-60, 120, 60)
const rim = new THREE.DirectionalLight(0xbfe6ff, 0.9); rim.position.set(80, 50, -120)
scene.add(key, rim)
const camera = new THREE.PerspectiveCamera(28, 1, 5, 3000)

// ---------------------------------------------------------------- the ways signals take
const flowShader = {
  uniforms: { time: { value: 0 }, color: { value: new THREE.Color() }, show: { value: 0 }, len: { value: 1 } },
  vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u; uniform float time,show,len; uniform vec3 color;
    void main(){ float d=fract(u.x*len/46.-time*.75); float p=smoothstep(.55,1.,d);
    gl_FragColor=vec4(mix(color,vec3(1.),p*.55),show*(.22+p*.78)); }`,
}
const LIFT = 13, flows = []
function addFlow(way, color, lifted) {
  const refs = way.split(' ')
  const points = refs.map((r) => new THREE.Vector3(parts[r].mid.x, parts[r].top + 1.2 + (lifted(r) ? LIFT : 0), parts[r].mid.z))
  const curve = new THREE.CurvePath()
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], up = 3 + a.distanceTo(b) * 0.2
    curve.add(new THREE.CubicBezierCurve3(a, a.clone().setY(Math.max(a.y, b.y) + up), b.clone().setY(Math.max(a.y, b.y) + up), b))
  }
  const m = new THREE.ShaderMaterial({ ...flowShader, uniforms: THREE.UniformsUtils.clone(flowShader.uniforms), transparent: true, depthTest: false, depthWrite: false })
  m.uniforms.color.value.set(color); m.uniforms.len.value = curve.getLength()
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 40 * (points.length - 1), 0.55, 6), m)
  mesh.renderOrder = 5; mesh.visible = false
  board.add(mesh)
  const f = { m, mesh, want: 0 }
  flows.push(f)
  return f
}
for (const c of chapters) c.flows = (c.flow ?? []).map(([color, way]) => addFlow(way, color, (r) => c.focus?.includes(parts[r].group)))
for (const s of signals) s.flows = s.way.map((w) => addFlow(w, s.scene ? 0x2ccbff : 0x4be3a0, () => false))

// Bluetooth, as rings from the processor.
const rings = [0, 1, 2].map(() => {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x2ccbff, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
  r.rotation.x = -Math.PI / 2
  board.add(r)
  return r
})

// ---------------------------------------------------------------- the lights
const LEDS = 14, GAP = 5
const strips = new THREE.Group(); board.add(strips)
const dot = new THREE.Object3D()
const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(3.5, 1, 3.5), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }), lights.length * LEDS)
const glowAt = new Float32Array(lights.length * LEDS * 3), glowColor = new Float32Array(lights.length * LEDS * 3)
const stripMat = new THREE.MeshStandardMaterial({ color: 0x1a212b, roughness: 0.7, transparent: true })
const wireMat = new THREE.MeshStandardMaterial({ color: 0x39465a, roughness: 0.6, transparent: true })
lights.forEach((l, i) => {
  const [x, z] = l.at, long = (LEDS - 1) * GAP
  const s = new THREE.Mesh(new THREE.BoxGeometry(long + 7, 0.8, 7), stripMat); s.position.set(x + long / 2, -1, z); strips.add(s)
  const c = parts[l.from].mid, side = l.from === 'CN3' || l.from === 'CN4'
  const from = side ? new THREE.Vector3(39, 3, c.z + (i % 2 ? 2 : -2)) : new THREE.Vector3(c.x + (i % 2 ? 2 : -2), 3, 49)
  const to = new THREE.Vector3(x - 3.5, -1, z)
  const wire = new THREE.CubicBezierCurve3(from, side ? from.clone().setX(56) : from.clone().setZ(66), to.clone().setX(x - 14), to)
  strips.add(new THREE.Mesh(new THREE.TubeGeometry(wire, 28, 0.7, 6), wireMat))
  for (let k = 0; k < LEDS; k++) {
    const n = i * LEDS + k
    dot.position.set(x + k * GAP, 0, z); dot.updateMatrix(); chips.setMatrixAt(n, dot.matrix); chips.setColorAt(n, new THREE.Color(0x2a323d))
    glowAt.set([x + k * GAP, 1, z], n * 3)
  }
})
strips.add(chips)
const soft = document.createElement('canvas'); soft.width = soft.height = 64
{ const x = soft.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.25, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) }
const glowGeo = new THREE.BufferGeometry()
glowGeo.setAttribute('position', new THREE.BufferAttribute(glowAt, 3)); glowGeo.setAttribute('color', new THREE.BufferAttribute(glowColor, 3))
strips.add(new THREE.Points(glowGeo, new THREE.PointsMaterial({ size: 78, toneMapped: false, map: new THREE.CanvasTexture(soft), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })))

// ---------------------------------------------------------------- the page
const main = $('main')
let signal = null, signalAt = 0, pull = 0.55, picked = null
chapters.forEach((c, i) => {
  const s = document.createElement('section')
  if (c.tall && i) s.style.minHeight = `${c.tall * 130}svh`
  s.innerHTML = `<div class="copy"><h${i ? 2 : 1}>${c.title}</h${i ? 2 : 1}><p>${c.text.replace('{parts}', total)}</p></div>`
  const copy = s.firstChild
  if (c.play) {
    const box = copy.appendChild(Object.assign(document.createElement('div'), { className: 'controls' }))
    for (const x of signals) {
      const b = box.appendChild(Object.assign(document.createElement('button'), { textContent: x.name }))
      b.setAttribute('aria-pressed', false)
      b.onclick = () => { signal = signal === x ? null : x; signalAt = now; for (const y of box.children) y.setAttribute('aria-pressed', y === b && !!signal) }
      if (x.id === 'brake') c.first = b
    }
  }
  if (c.explore) {
    copy.insertAdjacentHTML('beforeend', '<div class="controls explore"><label class="slide">Pull apart<input type="range" min="0" max="100" value="55"></label></div>')
    const box = copy.lastChild
    box.querySelector('input').oninput = (e) => { pull = e.target.value / 100 }
    const row = box.appendChild(Object.assign(document.createElement('div'), { className: 'row' }))
    for (const [id, g] of Object.entries(groups)) {
      const b = row.appendChild(Object.assign(document.createElement('button'), { textContent: g.name }))
      b.dataset.group = id; b.onclick = () => pick(picked === id ? null : id)
    }
    box.insertAdjacentHTML('beforeend', '<p class="info" aria-live="polite"></p>')
  }
  main.append(s)
  c.section = s
})
$('footer').textContent = note
function pick(id) {
  picked = id
  document.querySelectorAll('[data-group]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.group === id))
  $('.info').innerHTML = id ? `<b>${groups[id].name}</b>${groups[id].about}` : ''
}
pick(null)

const tags = []
const addTag = (label, spot, when, cls = '') => {
  const [text, stem] = [label].flat(), el = document.createElement('div'); if (stem) el.style.setProperty('--stem', `${stem}px`); el.className = `tag ${cls}`; el.innerHTML = `<span>${text}</span>`; $('#tags').append(el)
  tags.push({ el, spot, when })
  return el
}
chapters.forEach((c, i) => { for (const [ref, text] of Object.entries(c.tags ?? {})) addTag(text, () => [parts[ref].mid.x, parts[ref].top + parts[ref].y, parts[ref].mid.z], () => near === i && settled) })
lights.forEach((l) => { l.tag = addTag(l.name, () => [l.at[0] - 3, 0, l.at[1] - 9], () => chapters[near].lights && settled, 'flat') })

// ---------------------------------------------------------------- turning it by hand
const turn = { az: 0, el: 0 }
let drag = null
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY
  turn.az -= dx * 0.4
  if (e.pointerType === 'mouse') turn.el = clamp(turn.el + dy * 0.3, -70, 70)
})
canvas.addEventListener('pointercancel', () => { drag = null })
canvas.addEventListener('pointerup', (e) => {
  if (drag && drag.far < 6 && chapters[near].explore) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((e.clientX / size.w) * 2 - 1, 1 - (e.clientY / size.h) * 2), camera)
    let best = null
    for (const p of Object.values(parts)) {
      if (!p.group) continue
      const hit = ray.intersectObject(p.node, true)[0]
      if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, g: p.group }
    }
    pick(best && best.g !== picked ? best.g : null)
  }
  drag = null
})

// ---------------------------------------------------------------- every frame
const size = { w: 0, h: 0 }
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (w === size.w && h === size.h) return
  size.w = w; size.h = h
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false)
  camera.aspect = w / h
}

/** Which two chapters the page is between, and how far. Each one holds still while it is read. */
function where() {
  const mid = scrollY + innerHeight / 2
  let i = 0
  const c = chapters.map((x) => x.section.offsetTop + (wide() ? x.section.offsetHeight / 2 : x.section.offsetHeight - innerHeight / 2))
  while (i < c.length - 1 && mid > c[i + 1]) i++
  if (i === c.length - 1) return [i, i, 0]
  return [i, i + 1, ease(clamp(((mid - c[i]) / (c[i + 1] - c[i]) - 0.25) / 0.5))]
}

let near = 0, settled = true, now = 0, last = 0
const cur = { x: 0, y: 0, z: 0, az: 0, el: 0, dist: 0, apart: 0, lights: 0, radio: 0, spin: 0, up: 0, dim: Object.fromEntries(Object.keys(groups).map((g) => [g, 0])), base: 0, ready: false }
const v = new THREE.Vector3(), tint = new THREE.Color(), black = new THREE.Color(0)

function lightColor(i, k, out) {
  out.setRGB(0, 0, 0)
  if (!signal || !signal.on.includes(i)) return out
  const t = now - signalAt - 0.45       // the signal needs a moment to cross the board
  if (t < 0) return out
  if (signal.scene) return out.setHSL((k / LEDS * 0.5 + i * 0.12 - t * 0.22) % 1 + 1, 1, 0.5)
  if (signal.blink) { const b = t % 0.9; return b < 0.6 && k / LEDS < b / 0.3 ? out.set(signal.color) : out }
  return out.set(signal.color)
}

function frame(ms) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, ms / 1000 - last); last = ms / 1000; now += dt
  if (document.hidden) return
  resize()
  const [a, b, t] = where(), A = chapters[a], B = chapters[b]
  const was = near
  near = t < 0.5 ? a : b
  settled = t < 0.12 || t > 0.88
  if (was !== near) {
    if (chapters[near].play && !signal) chapters[near].first.click()
    if (!chapters[near].play && signal) { signal = null; for (const x of document.querySelectorAll('.controls [aria-pressed=true]')) if (!x.dataset.group) x.setAttribute('aria-pressed', false) }
  }
  if (!drag && !chapters[near].explore) { const k = Math.exp(-dt * 1.6); turn.az *= k; turn.el *= k }

  // Where everything should be.
  const mix = (f) => lerp(f(A), f(B), t)
  const goal = { x: mix((c) => c.look[0]), y: mix((c) => c.look[1]), z: mix((c) => c.look[2]), az: mix((c) => c.az), el: mix((c) => c.el), dist: mix((c) => c.dist),
    apart: mix((c) => (c.explore ? pull : c.apart ?? 0)), lights: mix((c) => (c.lights ? 1 : 0)), radio: mix((c) => (c.radio ? 1 : 0)), spin: mix((c) => (c.spin ? 1 : 0)), up: mix((c) => (c.explore ? 1 : 0)) }
  const k = calm || !cur.ready ? 1 : 1 - Math.exp(-dt * 7)
  for (const n in goal) cur[n] = lerp(cur[n], goal[n], k)
  const light = (c, g) => (c.explore && picked ? (g === picked ? 1 : 0.06) : c.focus ? (g && c.focus.includes(g) ? 1 : g ? 0.045 : 0.24) : 1)
  for (const g in cur.dim) cur.dim[g] = lerp(cur.dim[g], mix((c) => light(c, g)), k)
  cur.base = lerp(cur.base, mix((c) => light(c, null)), k)
  cur.ready = true

  for (const { m, base, group } of mats) {
    const d = group ? cur.dim[group] : cur.base
    m.color.copy(base).lerp(black, 1 - d); m.envMapIntensity = d
    m.roughness = lerp(0.9, m.userData.r ??= m.roughness, d)
  }
  // Taller parts and the middle of the board rise further, so they do not hide each other.
  for (const p of Object.values(parts)) {
    let y = p.rest
    if (p.layer !== undefined) y += [-26, 0, 15, 26][p.layer + 1] * cur.apart
    else {
      y += (40 + p.top * 0.9 + (p.mid.x + 40) * 0.12) * cur.apart
      y += LIFT * mix((c) => (c.focus?.includes(p.group) ? 1 : 0)) * (1 - cur.apart)
    }
    p.y = calm ? y : lerp(p.y, y, 1 - Math.exp(-dt * 8)); p.node.position.y = p.y
    p.node.position.x = p.layer === undefined ? p.mid.x * 0.12 * cur.apart : 0
    p.node.position.z = p.layer === undefined ? p.mid.z * 0.12 * cur.apart : 0
  }

  const active = new Set(settled ? chapters[near].flows : [])
  if (signal && settled) signal.flows.forEach((f) => active.add(f))
  for (const f of flows) {
    const u = f.m.uniforms; u.show.value = lerp(u.show.value, active.has(f) ? 1 : 0, 1 - Math.exp(-dt * 6))
    f.mesh.visible = u.show.value > 0.01; if (!calm) u.time.value = now
  }
  const from = parts.U1
  rings.forEach((r, i) => {
    const s = calm ? (i + 1) / 3.5 : (now * 0.45 + i / 3) % 1
    r.position.set(from.mid.x, from.top + from.y + 2, from.mid.z); r.scale.setScalar(8 + s * 34); r.material.opacity = (1 - s) * cur.radio; r.visible = cur.radio > 0.01
  })

  strips.visible = cur.lights > 0.02
  if (strips.visible) {
    stripMat.opacity = wireMat.opacity = chips.material.opacity = cur.lights
    lights.forEach((l, i) => {
      let any = 0
      for (let n = 0; n < LEDS; n++) {
        lightColor(i, n, tint); const j = i * LEDS + n
        const s = cur.lights * 0.4; glowColor[j * 3] = tint.r * s; glowColor[j * 3 + 1] = tint.g * s; glowColor[j * 3 + 2] = tint.b * s
        any += tint.r + tint.g + tint.b
        chips.setColorAt(j, any && tint.r + tint.g + tint.b ? tint : tint.set(0x2a323d))
      }
      l.tag.classList.toggle('lit', any > 0)
    })
    chips.instanceColor.needsUpdate = true; glowGeo.attributes.color.needsUpdate = true
  }

  // The camera leaves room for the words: to the right of them, or above them on a phone.
  const el = clamp(cur.el + turn.el, -60, 86) * Math.PI / 180
  const az = (cur.az + turn.az + (calm ? 0 : Math.sin(now * 0.35) * 9 * cur.spin + Math.sin(now * 0.5) * 1.6)) * Math.PI / 180
  const dist = cur.dist * (wide() ? Math.max(1, 1.55 / camera.aspect) : Math.max(1, 0.72 / camera.aspect) * lerp(1.24, 1.7, cur.lights))
  camera.position.set(cur.x + Math.sin(az) * Math.cos(el) * dist, cur.y + Math.sin(el) * dist, cur.z + Math.cos(az) * Math.cos(el) * dist)
  camera.lookAt(cur.x, cur.y, cur.z)
  if (wide()) camera.setViewOffset(size.w, size.h, -size.w * 0.16, 0, size.w, size.h)
  else camera.setViewOffset(size.w, size.h, 0, size.h * lerp(0.13, 0.25, cur.up), size.w, size.h)
  camera.updateMatrixWorld()
  renderer.render(scene, camera)

  for (const g of tags) {
    const on = g.when()
    g.el.classList.toggle('on', !!on)
    if (!on) continue
    v.set(...g.spot()).project(camera)
    g.el.style.transform = `translate(${((v.x + 1) / 2) * size.w}px,${((1 - v.y) / 2) * size.h}px) translateY(-100%)`
  }
}
requestAnimationFrame((ms) => { last = ms / 1000; frame(ms); $('#wait').classList.add('gone') })
if (new URLSearchParams(location.search).has('count')) requestAnimationFrame(() => console.log(renderer.info.render))
