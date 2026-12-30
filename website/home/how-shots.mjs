// Takes the phone pictures for the How it works page from the app's demo. Start the app first (in app/: npm run dev -- --port 5199). Needs Playwright.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const here = new URL('.', import.meta.url).pathname
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 })
page.setDefaultTimeout(8000)
await page.goto('http://localhost:5199/?demo')
// The pretend gauge is only in the demo. The page draws the gauge itself.
await page.addStyleTag({ content: '.bubble,.pretend-large{opacity:0!important}.pretend-large{height:0!important;margin:0!important;overflow:hidden}' })
const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${here}how-${name}.jpg`, type: 'jpeg', quality: 84 }) }
await page.click("text=I've used this app before"); await page.click('.agree input'); await page.click('text=Accept and continue')
await page.waitForTimeout(500)
await page.evaluate(() => { const h = [...document.querySelectorAll('h3')].find((x) => x.textContent === 'Digital'); h.closest('main').scrollTop += 0; h.scrollIntoView({ block: 'start' }) })
await shot('pick')
await page.click('[data-pick="digital/segments"]'); await page.waitForTimeout(500)
await page.locator('button', { hasText: /^Cream$/ }).click()
await page.evaluate(() => { for (const e of document.querySelectorAll('*')) e.scrollTop = 0; document.activeElement?.blur() })
await shot('change')
await page.click('text=Connect and upload'); await page.click('text=Connect by Bluetooth'); await page.click('text=Gauge-1A2B')
await page.waitForSelector('#code')
await page.fill('#code', '418206'); await shot('code')
await page.fill('#code', await page.locator('.pretend-text b').first().textContent()); await page.click('text=Unlock')
await page.locator('button', { hasText: /On Gauge-1A2B/ }).waitFor({ timeout: 40000 })
await page.locator('[aria-label="Close"]').last().click()
await shot('sent')
console.log((await page.innerText('body')).slice(-200))
await browser.close()
