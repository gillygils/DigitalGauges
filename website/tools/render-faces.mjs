// Draws gauge faces for the website with the app's own drawing code, so they always match the product.
// Start the app first (in app/: npm run dev -- --port 5199), then: node website/tools/render-faces.mjs
// Needs Playwright. The pictures are renders, drawn at twice the gauge's 480x480 pixels.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const APP = process.env.APP_URL ?? 'http://localhost:5199/'
const out = new URL('../concepts/', import.meta.url).pathname
mkdirSync(out + 'faces', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(APP + '?demo')
await page.waitForTimeout(1000)
const faces = await page.evaluate(async () => {
  const { GALLERY } = await import('/src/gauge/gallery.ts')
  const { drawFace, drawStatics, drawLive } = await import('/src/gauge/render.ts')
  const { buildLayout } = await import('/src/gauge/layout.ts')
  const { activeReadings } = await import('/src/gauge/scene.ts')
  const VALUES = { boost: 14.2, rpm: 4200, speed: 62, oil_pressure: 58, fuel_pressure: 52, lambda: 12.4, coolant_temp: 194, battery: 14.1 }
  const K = 2, S = 480 * K
  const draw = (scene, theme, values = {}) => {
    const c = document.createElement('canvas'); c.width = c.height = S
    const x = c.getContext('2d'); x.scale(K, K)
    x.beginPath(); x.arc(240, 240, 240, 0, 7); x.clip()
    const layout = buildLayout(scene), p = scene.colors[theme]
    const frames = activeReadings(scene).map((r) => {
      const v = values[r.source] ?? VALUES[r.source]
      return { shown: v, value: v, alerts: { high: r.warnHigh !== null && v >= r.warnHigh, low: r.warnLow !== null && v <= r.warnLow } }
    })
    drawFace(x, scene, theme, null); drawStatics(x, layout, p, theme); drawLive(x, layout, p, theme, frames)
    return c.toDataURL('image/webp', 0.9)
  }
  const pick = (c, f) => GALLERY.find((g) => g.id === c).faces.find((g) => g.id === f)
  const all = {}
  const add = (name, c, f, source, theme = 'day', values) => { all[name] = draw(pick(c, f).build(source), theme, values) }
  add('boost-black', 'combo', 'black', 'boost'); add('boost-black-night', 'combo', 'black', 'boost', 'night')
  add('boost-solid', 'digital', 'solid', 'boost'); add('boost-solid-night', 'digital', 'solid', 'boost', 'night')
  add('boost-solid-high', 'digital', 'solid', 'boost', 'day', { boost: 24.6 })
  add('oil-white', 'classic', 'white', 'oil_pressure'); add('oil-white-night', 'classic', 'white', 'oil_pressure', 'night')
  add('oil-low', 'digital', 'solid', 'oil_pressure', 'day', { oil_pressure: 11 })
  add('water-cream', 'classic', 'cream', 'coolant_temp'); add('water-cream-night', 'classic', 'cream', 'coolant_temp', 'night')
  add('rpm-race', 'classic', 'race', 'rpm'); add('afr-green', 'classic', 'green', 'lambda'); add('fuel-blue', 'classic', 'blue', 'fuel_pressure')
  add('speed-white', 'combo', 'white', 'speed'); add('oil-combo-cream', 'combo', 'cream', 'oil_pressure')
  add('afr-segments', 'digital', 'segments', 'lambda'); add('water-fine', 'digital', 'fine', 'coolant_temp')
  add('volts-thin', 'digital', 'thin', 'battery'); add('speed-retro', 'digital', 'retro', 'speed'); add('speed-plain', 'digital', 'plain', 'speed')
  add('tach-arc', 'tach', 'arc'); add('tach-arc-night', 'tach', 'arc', undefined, 'night'); add('tach-segments', 'tach', 'segments'); add('tach-dial', 'tach', 'dial'); add('tach-dial-night', 'tach', 'dial', undefined, 'night')
  add('pair-boost-afr', 'pair', 'boost-afr'); add('pair-oil-water', 'pair', 'oil-water'); add('pair-fuel-volts', 'pair', 'fuel-volts')
  for (const f of ['digital', 'segments', 'dials', 'combo', 'mixed', 'fine']) add('four-' + f, 'four', f)
  // The app's own example color ranges. They show how it works, and are not tuning advice.
  const { exampleBands } = await import('/src/gauge/bands.ts')
  const s = pick('digital', 'solid').build('lambda')
  s.single.bands = exampleBands(s.single)
  all['afr-ranges'] = draw(s, 'day', { lambda: 14.7 })
  return all
})
for (const [name, url] of Object.entries(faces)) writeFileSync(`${out}faces/${name}.webp`, Buffer.from(url.split(',')[1], 'base64'))
console.log(Object.keys(faces).length, 'faces')
await browser.close()
