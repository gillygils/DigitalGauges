// Builds firmware/faces/*.dgf from the app's own scenes and drawing code.
//
// Needs `npm install` in app/, and Playwright with Chromium. Run from anywhere:
//   node firmware/tools/make_samples.mjs [folder for preview pictures]
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const tools = dirname(fileURLToPath(import.meta.url))
const root = join(tools, '..', '..')
const need = createRequire(join(root, 'app', 'package.json'))
const { build } = await import(pathToFileURL(need.resolve('vite')).href)
const { chromium } = createRequire(import.meta.url)('playwright')

const bundle = await build({
  root: tools, configFile: false, logLevel: 'error',
  resolve: { alias: { '@fontsource': join(root, 'app', 'node_modules', '@fontsource') } },
  build: { write: false, assetsInlineLimit: 1e8, lib: { entry: join(tools, 'samples.ts'), formats: ['iife'], name: 'x', fileName: 'x' } },
})
const files = [bundle].flat()[0].output
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => { throw e })
await page.setContent('<!doctype html><title>x</title>')
for (const f of files) if (f.fileName.endsWith('.css')) await page.addStyleTag({ content: String(f.source) })
for (const f of files) if (f.type === 'chunk') await page.addScriptTag({ content: f.code })
await page.evaluate(() => window.samples.ready())

const out = join(tools, '..', 'faces')
mkdirSync(out, { recursive: true })
const previews = process.argv[2]
const CASES = {
  middle: ['day', { boost: 60, rpm: 4200, speed: 105, oil_pressure: 310, fuel_pressure: 300, lambda: 0.95, coolant_temp: 90, battery: 13.8 }],
  warning: ['night', { boost: 180, rpm: 7000, speed: 240, oil_pressure: 60, fuel_pressure: 100, lambda: 1.2, coolant_temp: 120, battery: 11.2 }],
  lost: ['day', { boost: null, rpm: null, speed: null, oil_pressure: null, fuel_pressure: null, lambda: null, coolant_temp: null, battery: null }],
}
for (const id of await page.evaluate(() => window.samples.ids)) {
  const bytes = Buffer.from(await page.evaluate((i) => window.samples.face(i), id), 'base64')
  writeFileSync(join(out, `${id}.dgf`), bytes)
  console.log(id, bytes.length)
  if (previews)
    for (const [name, [theme, base]] of Object.entries(CASES))
      writeFileSync(join(previews, `${id}.${name}.rgba`),
        Buffer.from(await page.evaluate(([i, t, b]) => window.samples.preview(i, t, b), [id, theme, base]), 'base64'))
}
await browser.close()
