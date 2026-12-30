import assert from 'node:assert/strict'
import test from 'node:test'
import { contrast, hexToRgb, luminance, toScreenColors } from '../src/gauge/color.ts'
import { labelsOverlap } from '../src/gauge/checks.ts'
import { FONTS, getFont, textWidth } from '../src/gauge/fonts.ts'
import { C, SIZE, buildLayout, formatValue, polar, quarterAt, nextAlerts, ticks, valueToAngle } from '../src/gauge/layout.ts'
import { BARS, PRESETS, activeReadings, defaultReading, defaultScene, limitError, parseScene, rangeError, withUnit, type Reading, type Scene, type Style } from '../src/gauge/scene.ts'
import { IDEAS } from '../src/gauge/custom.ts'
import { SOURCES, convert } from '../src/gauge/sources.ts'

test('angles run clockwise from lower left and stop at the ends', () => {
  assert.equal(valueToAngle(-15, -15, 30), 135)
  assert.equal(valueToAngle(30, -15, 30), 405)
  assert.equal(valueToAngle(7.5, -15, 30), 270)
  assert.equal(valueToAngle(99, -15, 30), 405)
  assert.equal(valueToAngle(-99, -15, 30), 135)
})

test('ticks avoid rounding drift and never pass the maximum', () => {
  assert.deepEqual(ticks(0.7, 1.3, 0.1), [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3])
  assert.deepEqual(ticks(0, 10, 4), [0, 4, 8])
})

test('small negatives do not show as -0.0', () => {
  assert.equal(formatValue(-0.04, 1), '0.0')
  assert.equal(formatValue(-0.06, 1), '-0.1')
})

test('units convert through the firmware base unit', () => {
  const [psi, bar, kpa] = SOURCES.find((s) => s.id === 'boost')!.units
  assert.equal(convert(22, psi, bar), 1.52)
  assert.equal(convert(22, psi, kpa), 152)
  const [f, c] = SOURCES.find((s) => s.id === 'coolant_temp')!.units
  assert.equal(convert(212, f, c), 100)
})

const widestValue = (r: Reading) => [r.min, r.max].map((v) => formatValue(v, r.decimals))
  .sort((a, b) => textWidth(b, 100, r.font) - textWidth(a, 100, r.font))[0]

/** Lists text that leaves the circle or touches other text, at its widest. */
function textProblems(scene: Scene, name: string): string[] {
  const out: string[] = []
  const layout = buildLayout(scene)
  const boxes: { id: string; x: number; y: number; w: number; h: number }[] = []
  for (const p of [...layout.statics, ...layout.live]) {
    const t = p.type === 'text' ? [p.id, p.text] : p.type === 'alert' ? [`${p.text}${p.reading}`, p.text]
      : p.type === 'nodata' ? [`nodata${p.reading}`, p.text] : p.type === 'number' ? [`number${p.reading}`, widestValue(activeReadings(scene)[p.reading])] : null
    if (t && 'size' in p) boxes.push({ id: t[0], x: p.x, y: p.y, w: textWidth(t[1], p.size, p.font), h: p.size * getFont(p.font).height })
  }
  // The rim bars and zone marks fill the edge of the four-reading scene.
  const edge = scene.kind === 'quad' && scene.quadStyles.includes('digital') ? 204 : SIZE / 2 - 2
  for (const b of boxes) if (Math.hypot(Math.abs(b.x - C) + b.w / 2, Math.abs(b.y - C) + b.h / 2) > edge) out.push(`${name}: ${b.id} reaches the edge`)
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    // HIGH and LOW share one place, because only one can show at a time.
    const spot = (id: string) => id.replace(/HIGH|LOW|nodata/, '')
    if (/HIGH|LOW/.test(a.id) && spot(a.id) === spot(b.id)) return
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) out.push(`${name}: ${a.id} touches ${b.id}`)
  }))
  if (labelsOverlap(layout)) out.push(`${name}: labels overlap`)
  return out
}

// The user's own can have long names and units, and any range.
const made = [IDEAS[0], IDEAS[1], { name: 'Transmission temperature', unit: 'mm/s', min: -500, max: 10000, decimals: 0, warnHigh: 9000, warnLow: 100 }]
  .map((c) => defaultReading('x_a', { ...c, id: 'x_a' }))
const everyReading = [...SOURCES.flatMap((src) => src.units.map((u) => withUnit(defaultReading(src.id), u.id))), ...made]

test('every reading is valid and fits every single-gauge style and font', () => {
  const problems: string[] = []
  for (const single of everyReading) for (const style of ['analog', 'digital', 'combo'] as Style[]) for (const font of FONTS) {
    for (const { id: bar } of style === 'digital' ? BARS : BARS.slice(0, 1)) {
    const s: Scene = { ...defaultScene(), style, single: { ...single, font: font.id, bar } }
    const name = `${single.source} ${single.unit} ${style} ${bar} ${font.id}`
    assert.equal(rangeError(single), null, name)
    assert.equal(limitError(single), null, name)
    assert.ok(parseScene(JSON.stringify(s)), name)
    problems.push(...textProblems(s, name))
    }
  }
  assert.deepEqual(problems, [])
})

test('every reading fits each quarter of the four-reading scene in every style', () => {
  const problems: string[] = []
  for (const plain of everyReading) for (const font of FONTS) for (const y of ['analog', 'digital', 'combo'] as Style[]) {
    const r = { ...plain, font: font.id }
    problems.push(...textProblems({ ...defaultScene(), kind: 'quad', quad: [r, r, r, r], quadStyles: [y, y, y, y] }, `${r.source} ${r.unit} ${font.id} ${y}`))
  }
  assert.deepEqual(problems, [])
})

test('four-reading bars stay in their own quarter and rise with the value', () => {
  for (const p of buildLayout({ ...defaultScene(), kind: 'quad' }).live) {
    if (p.type !== 'arc') continue
    const ends = [p.min, p.max].map((v) => polar(valueToAngle(v, p.min, p.max, p.start, p.sweep), 224))
    for (const [x, y] of ends) assert.equal(quarterAt(x, y), p.reading)
    assert.ok(ends[1][1] < ends[0][1] - 100)
  }
})

test('designs saved by the first version still open', () => {
  const { kind: _k, single, quad: _q, ...look } = defaultScene()
  const s = parseScene(JSON.stringify({ ...look, ...single, bar: undefined, font: 'Oxanium', version: 1, label: 'MY BOOST', max: 40 }))
  assert.equal(s?.version, 2)
  assert.equal(s?.single.label, 'MY BOOST')
  assert.equal(s?.single.max, 40)
  assert.equal(s?.single.font, 'Oxanium')
  assert.equal(s?.single.bar, 'solid')
  assert.equal(s?.quad.length, 4)
})

test('a warning starts at the limit and clears only after the gap', () => {
  const s = defaultReading('boost') // high 22, range 45, gap 0.9
  let a = nextAlerts({ high: false, low: false }, 21.9, s)
  assert.equal(a.high, false)
  a = nextAlerts(a, 22, s)
  assert.equal(a.high, true)
  a = nextAlerts(a, 21.5, s)
  assert.equal(a.high, true)
  a = nextAlerts(a, 21, s)
  assert.equal(a.high, false)
  assert.deepEqual(nextAlerts({ high: true, low: true }, null, s), { high: false, low: false })
})

test('unusable ranges and limits are refused', () => {
  const s = defaultReading('boost')
  assert.ok(rangeError({ ...s, max: s.min }))
  assert.ok(rangeError({ ...s, step: 0 }))
  assert.ok(rangeError({ ...s, step: 0.1 }))
  assert.ok(limitError({ ...s, warnHigh: 99 }))
  assert.ok(limitError({ ...s, warnLow: 25 }))
})

test('damaged saves are ignored', () => {
  assert.equal(parseScene('{'), null)
  assert.equal(parseScene('null'), null)
  assert.equal(parseScene(JSON.stringify({ ...defaultScene(), quad: [] })), null)
  assert.equal(parseScene(JSON.stringify({ ...defaultScene(), colors: {} })), null)
})

test('colors are cut to 5-6-5 bits', () => {
  const px = new Uint8ClampedArray([255, 110, 7, 255])
  toScreenColors(px)
  assert.deepEqual([...px], [255, 109, 0, 255])
})

test('ready-made colors are readable on their own face', () => {
  for (const p of PRESETS) for (const t of ['day', 'night'] as const) {
    const c = p.colors[t]
    for (const k of ['marks', 'live', 'number', 'warn'] as const) {
      const ratio = contrast(luminance(hexToRgb(c[k])), luminance(hexToRgb(c.face)))
      assert.ok(ratio >= (t === 'day' ? 4.5 : 3), `${p.id} ${t} ${k} ${ratio.toFixed(2)}`)
    }
  }
})

test('designs with one shared font keep it on every gauge', () => {
  const d = defaultScene()
  const old = (r: object) => ({ ...r, font: undefined, bar: undefined })
  const s = parseScene(JSON.stringify({ ...d, font: 'B612', quadStyles: undefined, single: old(d.single), quad: d.quad.map(old) }))
  assert.ok(s && !('font' in s))
  assert.ok([s.single, ...s.quad].every((r) => r.font === 'B612' && r.bar === 'solid'))
})
