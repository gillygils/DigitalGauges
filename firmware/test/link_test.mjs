// Tests tools/gauge_tool.html against the gauge's real link code, with some data
// damaged or lost on the way. Needs Playwright.
//   g++ -I<cjson> -I../gauge fake_gauge.cpp <cjson>/cJSON.c -o fake_gauge
//   node link_test.mjs ./fake_gauge [screenshot.png]
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const here = (p) => fileURLToPath(new URL(p, import.meta.url))

const gauge = spawn(process.argv[2])
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 620, height: 900 }, deviceScaleFactor: 2 })
let packets = 0, retries = 0
gauge.stdout.on('data', (d) => {
  retries += (String(d).match(/@RETRY/g) ?? []).length
  page.evaluate((b) => window.fromGauge(b), [...d]).catch(() => {})
})
await page.exposeFunction('toGauge', (b64) => {
  let b = Buffer.from(b64, 'base64')
  if (b.length > 2000) {
    packets++
    if (packets === 5) b[100] ^= 0xff
    if (packets === 9) b = b.subarray(0, 1500)
  }
  gauge.stdin.write(b)
})
await page.addInitScript(() => {
  let push
  window.fromGauge = (b) => push?.(new Uint8Array(b))
  const port = {
    async open() {
      this.readable = new ReadableStream({ start(c) { push = (b) => c.enqueue(b) } })
      this.writable = new WritableStream({ write: (b) => window.toGauge(btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''))) })
    },
    async setSignals() {},
  }
  Object.defineProperty(navigator, 'serial', { value: { requestPort: async () => port } })
})
page.on('dialog', (d) => d.accept())
page.on('pageerror', (e) => { throw e })
await page.goto('file://' + here('../tools/gauge_tool.html'))
const status = (text) => page.locator('#status', { hasText: text }).waitFor({ timeout: 25000 })

await page.click('#connect')
await status('Connected')
await page.setInputFiles('#file', here('../faces/boost.dgf'))
await status('boost is on the gauge')
assert.ok(retries >= 2, 'the damaged and lost blocks were sent again')
await page.setInputFiles('#file', here('../faces/four.dgf'))
await status('four is on the gauge')
await page.setInputFiles('#file', here('../faces/boost.dgf'))
await status('boost is on the gauge')
assert.equal(await page.locator('#faces li').count(), 2, 'the same name replaces the old face')

const bad = readFileSync(here('../faces/tach.dgf'))
bad[500000] ^= 1
await page.setInputFiles('#file', { name: 'bad.dgf', mimeType: '', buffer: bad })
await status('damaged')
await page.setInputFiles('#file', { name: 'photo.dgf', mimeType: '', buffer: Buffer.alloc(500) })
await status('not a face file')

await page.getByRole('button', { name: 'Show Four readings' }).click()
await status('Showing Four readings')
if (process.argv[3]) await page.screenshot({ path: process.argv[3] })
await page.getByRole('button', { name: 'Delete Boost' }).click()
await status('Deleted Boost')
assert.equal(await page.locator('#faces li').count(), 1)
await page.check('#night')
await page.waitForTimeout(300)
assert.equal(await page.locator('#status.bad').count(), 0)

// Sensors
await page.click('#tab-sensors')
await page.click('#add-afr')
await page.locator('.card .big', { hasText: '14.7 AFR' }).waitFor()  // 1.41 V at the chip is 2.35 V at the sensor
await page.click('#add-boost')
assert.equal(await page.locator('#inputs .card').count(), 2)
const boost = page.locator('#inputs .card').nth(1)
await boost.getByLabel('Use live volts for point 1').click()
await boost.locator('.big', { hasText: '0.0 psi' }).waitFor()
await boost.getByLabel('Point 1 psi').fill('-14.7')
await boost.getByLabel('Point 1 psi').press('Tab')
await boost.locator('.big', { hasText: '-14.7 psi' }).waitFor()
await boost.getByText('Set zero').click()
await status('too far from zero')
if (process.argv[3]) await page.screenshot({ path: process.argv[3].replace('.png', '-sensors.png'), fullPage: true })
await page.locator('#sensors-panel .save').click()
await status('Saved to the gauge')

// The car
await page.click('#tab-car')
await page.locator('#pids tr', { hasText: 'Engine RPM' }).locator('td', { hasText: '1726' }).waitFor()
await page.locator('#messages tr', { hasText: '3E9' }).waitFor()
await page.locator('#values tr', { hasText: 'Air/fuel' }).locator('td', { hasText: 'Sensor' }).waitFor()
await page.selectOption('#can-mode', 'obd')
await page.click('#add-signal')
await page.getByLabel('Message ID').fill('1F0')
await page.getByLabel('First byte').fill('7')
await page.getByLabel('First byte').press('Tab')
await page.locator('#car-panel .save').first().click()
await status('outside the message')
await page.getByLabel('First byte').fill('4')
await page.getByLabel('First byte').press('Tab')
await page.locator('#car-panel .save').first().click()
await status('Saved to the gauge')
assert.equal(await page.inputValue('#can-mode'), 'obd')
assert.equal(await page.getByLabel('Message ID').inputValue(), '1F0')
await page.waitForTimeout(600)
if (process.argv[3]) await page.screenshot({ path: process.argv[3].replace('.png', '-car.png'), fullPage: true })

// Wi-Fi settings, over USB
await page.click('#tab-wifi')
await page.locator('#wifi-state', { hasText: 'Off.' }).waitFor()
await page.click('#wifi-on')
await page.locator('#wifi-name', { hasText: 'Gauge-1A2B' }).waitFor()
await page.waitForFunction(() => !document.getElementById('gauge').inert)
if (process.argv[3]) await page.screenshot({ path: process.argv[3].replace('.png', '-wifi.png') })

// The page as the gauge serves it to a phone. It must be the same page.
const packed = readFileSync(here('../gauge/web_page.h'), 'utf8').match(/\{([\s\S]*)\}/)[1]
const html = gunzipSync(Buffer.from(packed.split(',').filter((x) => x.trim()).map(Number)))
assert.ok(html.equals(readFileSync(here('../tools/gauge_tool.html'))), 'run tools/make_web_page.mjs')

const airGauge = spawn(process.argv[2])
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage()
phone.on('pageerror', (e) => { throw e })
await phone.route('http://192.168.4.1/', (r) => r.fulfill({ contentType: 'text/html', body: html }))
let socket, longest = 0
await phone.routeWebSocket('ws://192.168.4.1/link', (ws) => {
  socket = ws
  ws.onMessage((m) => {
    longest = Math.max(longest, m.length)
    airGauge.stdin.write(m)
  })
})
airGauge.stdout.on('data', (d) => socket?.send(String(d)))
const phoneStatus = (text) => phone.locator('#status', { hasText: text }).waitFor({ timeout: 25000 })
await phone.goto('http://192.168.4.1/')
await phoneStatus('Connected')  // by itself, without a button
assert.equal(await phone.locator('#tab-wifi').isVisible(), false)
await phone.setInputFiles('#file', here('../faces/speed.dgf'))
await phoneStatus('speed is on the gauge')
assert.ok(longest <= 4300, 'messages fit the gauge\'s buffer')
assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone')
if (process.argv[3]) await phone.screenshot({ path: process.argv[3].replace('.png', '-phone.png') })
await phone.click('#tab-car')
await phone.locator('#pids tr', { hasText: 'Engine RPM' }).locator('td', { hasText: '1726' }).waitFor()
assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone')
await socket.close()
await phoneStatus('press Connect')
await phone.click('#connect')
await phoneStatus('Connected')
airGauge.kill()
console.log(`link test passed, ${retries} blocks sent again`)
gauge.kill()
await browser.close()
