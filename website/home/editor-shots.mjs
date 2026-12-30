// Takes the editor's pictures from the real app. Start it first (in app/: npm run dev -- --port 5199). Needs Playwright.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { blue, parts } from './custom-face.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const here = new URL('.', import.meta.url).pathname
const browser = await chromium.launch()
for (const [name, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) for (const logo of [false, true]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
  await page.goto('http://localhost:5199/')
  await page.click("text=I've used this app before"); await page.click('.agree input'); await page.click('text=Accept and continue')
  const file = await page.evaluate(async ([items, url, pack]) => {
    const { defaultScene } = await import('/src/gauge/scene.ts'), { packDesigns } = await import('/src/gauge/design.ts'), { importImage } = await import('/src/ui/images.ts')
    const s = { ...defaultScene(), kind: 'custom' }
    s.custom = { readings: [s.single], items }
    if (url) { s.colors = { ...s.colors, day: { ...s.colors.day, live: '#2CCBFF' } }; s.imageDim = 0; s.image = await importImage(new File([await (await fetch(url)).blob()], 'logo.jpg')) }
    return packDesigns([{ name: 'My own face', scene: s }])
  }, [parts(logo ? 1 : 0), logo ? 'data:image/jpeg;base64,' + readFileSync(here + 'logo-face.jpg').toString('base64') : null])
  await page.setInputFiles('input[type=file]', { name: 'face.dgproj', mimeType: 'application/json', buffer: Buffer.from(file) })
  await page.waitForTimeout(800)
  if (!(await page.locator('canvas.gauge').count())) await page.locator('button', { hasText: 'My own face' }).first().click()
  await page.waitForTimeout(1500)
  const box = await page.locator('canvas.gauge').boundingBox()
  console.log(name, logo, [box.x / width, box.y / height, box.width / width].map((v) => (v * 100).toFixed(3)).join(' '))
  await page.screenshot({ path: `${here}editor-${name}${logo ? '-logo' : ''}.jpg`, type: 'jpeg', quality: 84 })
  await page.close()
}
await browser.close()
