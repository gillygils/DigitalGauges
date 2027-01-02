// Tests tools/gauge_tool.html against the gauge's real link code, with some data
// damaged or lost on the way. Needs Playwright.
//   g++ -I<cjson> -I<miniz> -I../gauge fake_gauge.cpp <cjson>/cJSON.c <miniz>/miniz.c -o fake_gauge
//   node link_test.mjs ./fake_gauge [screenshot.png]
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { crc32, deflateRawSync, gunzipSync } from 'node:zlib'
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
const version = readFileSync(here('../gauge/version.h'), 'utf8').match(/"(\d+\.\d+\.\d+)"/)[1]
const changes = JSON.parse(readFileSync(here('../changelog.json'), 'utf8'))
assert.equal(changes[0].version, version, 'changelog.json starts with the version in gauge/version.h')
assert.ok(changes.every((c) => /^\d+\.\d+\.\d+$/.test(c.version) && c.date && c.notes.length))
assert.equal(await page.textContent('#version'), `Gauge program version ${version}.`)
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
await page.waitForFunction(() => !document.getElementById('gauge').inert)
await page.check('#demo')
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
await page.click('#record')
await page.waitForTimeout(500)
await page.click('#mark')
await page.waitForTimeout(500)
const [file] = await Promise.all([page.waitForEvent('download'), page.click('#record')])
const recorded = readFileSync(await file.path(), 'utf8')
assert.match(recorded, /^# speed 500 kbit\/s, state connected\n/)
assert.ok(recorded.split('\n').filter((l) => /^\d+ @MSG 1F0 s 0102FF3810270708 55$/.test(l)).length >= 2)
assert.match(recorded, /^\d+ # mark 1$/m)
// K-line: the cluster's groups are readable, and CAN and K-line cannot both use the pins
const group = page.locator('#groups tr', { hasText: 'liters' })
assert.deepEqual(await group.locator('td').allTextContents(), ['2', 'kind 36: 1, 2', '33 liters', '90 ohm', '21 °C'])
await page.getByText('The car introduced itself as 018A').waitFor()
await page.selectOption('#kline-mode', 'vw')
await page.click('#add-fuel')
await page.selectOption('#can-mode', 'obd')
await page.locator('#car-panel .save').first().click()
await status('turn one off')
await page.selectOption('#can-mode', 'off')
await page.locator('#car-panel .save').first().click()
await status('Saved to the gauge')
assert.deepEqual(await page.evaluate(() => [setup.demo, setup.kline]),
  [false, { mode: 'vw', values: [{ source: 'fuel_level', group: 2, field: 2, scale: 1.818182, offset: 0 }] }])
await page.selectOption('#kline-mode', 'off')
await page.locator('#vw-values button', { hasText: 'Remove' }).click()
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

// A reading made up in the app keeps its name and its place, and shows its value
await page.evaluate(() => {
  const custom = { id: 'x_trans1', name: 'Trans temp', unit: '°F', min: 100, max: 300, decimals: 0 }
  setup.inputs.push({ chip: 2, pin: 0, source: 'x_trans1', divider: 1.666667, points: [[0.5, 100], [4.5, 300]], minVolts: 0.2, maxVolts: 4.8, app: { custom } })
})
await page.locator('#car-panel .save').first().click()
await status('Saved to the gauge')
await page.locator('#values tr', { hasText: 'Trans temp' }).locator('td', { hasText: '187 °F' }).waitFor()
assert.equal(await page.evaluate(() => setup.inputs.at(-1).app.custom.name), 'Trans temp')
if (process.argv[3]) await page.screenshot({ path: process.argv[3].replace('.png', '-car.png'), fullPage: true })

// A name
await page.click('#tab-faces')
await page.fill('#name', 'Left pod')
await page.click('#rename')
await status('Renamed')
assert.equal(await page.inputValue('#name'), 'Left pod')

// Screen tuning
await page.click('#tab-screen')
await page.waitForFunction(() => document.getElementById('mhz').value === '16' && document.getElementById('edge').value === '1' && !document.getElementById('gauge').inert)
await page.selectOption('#edge', '0')
await status('Changed')
await page.waitForFunction(() => document.getElementById('edge').value === '0' && document.getElementById('drive').value === '2')
await page.waitForFunction(() => !document.getElementById('gauge').inert)

// Wi-Fi settings, over USB
await page.click('#tab-wifi')
await page.locator('#wifi-state', { hasText: 'cannot connect' }).waitFor()
await page.selectOption('#radio', 'wifi')
await page.locator('#wifi-name', { hasText: 'Gauge-1A2B' }).waitFor()
await page.waitForFunction(() => !document.getElementById('gauge').inert)
if (process.argv[3]) await page.screenshot({ path: process.argv[3].replace('.png', '-wifi.png') })

// The page as the gauge serves it to a phone. It must be the same page.
const pageBytes = readFileSync(here('../gauge/web_page.h'), 'utf8').match(/\{([\s\S]*)\}/)[1]
const html = gunzipSync(Buffer.from(pageBytes.split(',').filter((x) => x.trim()).map(Number)))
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

// Bluetooth: locked until the code is sent, and faces arrive packed in small pieces
const ble = spawn(process.argv[2], ['locked'])
let heard = '', lastLine = ''
ble.stdout.on('data', (d) => { heard += d })
const hear = async (text) => {
  for (let i = 0; !heard.includes(text); i++) {
    assert.ok(i < 500, `expected ${text}, got ${heard.slice(-200)}`)
    await new Promise((done) => setTimeout(done, 10))
  }
  lastLine = heard.slice(0, heard.indexOf(text))
  heard = heard.slice(heard.indexOf(text) + text.length)
}
const write = (b) => ble.stdin.write(b)
write('@GETSETUP\n')
await hear('@ERROR the gauge is waiting for the code')
write('@CODE 12345\n')
await hear('@ERROR that is not the code')  // it was not shown yet
write('@HELLO\n')
await hear('@LOCKED')
write('@SEND 5000 0\n@DELETE 0\n@NAME Mine\n@CODE 999999\n')
await hear('@ERROR that is not the code')
assert.ok(!heard.includes('@READY') && !heard.includes('@DONE'))
write('@CODE 012345\n')
await hear('@UNLOCKED')
write('@HELLO\n')
await hear('"deflate":true')
for (const good of ['Boost', '  Left pod ', 'Say "hi" \\', 'Öldruck ⛽', 'x'.repeat(24)]) {
  write(`@NAME ${good}\n@HELLO\n`)
  await hear('@DONE')
  await hear('@GAUGE ')
  await hear('\n')
  const line = lastLine
  assert.equal(JSON.parse(line).name, good.trim())
  assert.equal(JSON.parse(line).id, 'A1B2C3D4E5F6')
}
for (const bad of ['', '   ', 'x'.repeat(25), 'é'.repeat(13), 'tab\there', Buffer.from([0xff, 0x41]), Buffer.from([0xc0, 0x80]),
  Buffer.from([0xe2, 0x9b]), Buffer.from([0xc2, 0x85]), Buffer.from([0xed, 0xa0, 0x80])]) {
  write(Buffer.concat([Buffer.from('@NAME '), Buffer.from(bad), Buffer.from('\n')]))
  await hear('@ERROR a name needs')
}

async function sendPacked(packed, unpackedSize) {
  write(`@SENDZ ${packed.length} ${crc32(packed).toString(16)} ${unpackedSize}\n`)
  await hear('@READY 4096')
  for (let i = 0; i * 4096 < packed.length; i++) {
    const data = packed.subarray(i * 4096, (i + 1) * 4096), sum = Buffer.alloc(4)
    sum.writeUInt32LE(crc32(data))
    const block = Buffer.concat([data, sum])
    for (let at = 0; at < block.length; at += 180) write(block.subarray(at, at + 180))
    await hear(`@OK ${i}`)
  }
}
for (const id of ['boost', 'tach', 'speed', 'four', 'mixed']) {
  const face = readFileSync(here(`../faces/${id}.dgf`)), packed = deflateRawSync(face)
  await sendPacked(packed, face.length)
  await hear('@SAVED')
}
const face = readFileSync(here('../faces/boost.dgf')), packed = deflateRawSync(face)
await sendPacked(packed, face.length - 1)  // would overflow
await hear('@ERROR the face could not be unpacked')
await sendPacked(packed, face.length + 1)
await hear('@ERROR the face could not be unpacked')
await sendPacked(packed.subarray(0, packed.length / 2), face.length)
await hear('@ERROR the face could not be unpacked')
await sendPacked(Buffer.alloc(3000, 0xA5), face.length)
await hear('@ERROR the face could not be unpacked')
write(`@SENDZ 5000 0 99999999\n`)
await hear('@ERROR that face is too big')
ble.kill()
console.log(`link test passed, ${retries} blocks sent again`)
gauge.kill()
await browser.close()
