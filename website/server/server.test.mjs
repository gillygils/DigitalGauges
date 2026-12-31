import { test, before, after } from 'node:test'
import assert from 'node:assert'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeServer } from './server.mjs'
import { people, without, csv, summary } from './signups.mjs'

const dataDir = mkdtempSync(join(tmpdir(), 'gilwerks-')), file = join(dataDir, 'signups.jsonl')
const server = makeServer({ dataDir, contact: 'hi@example.com' }); let base, ip = 0
before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}` })
after(() => server.close())
const post = (body, headers = {}) => fetch(`${base}/api/waitlist`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.0.0.${++ip}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const saved = () => (existsSync(file) ? readFileSync(file, 'utf8') : '')
const raw = (path, headers = {}) => new Promise((done) => request(base, { path, headers }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => done({ status: res.statusCode, body: b, headers: res.headers })) }).end())

test('signing up, the two questions, and signing up again', async () => {
  const { id } = await (await post({ email: ' Sam@Example.com ', face: 'digital-solid', reading: 'boost' })).json()
  assert.equal((await post({ id, count: '2', car: 'Ford Focus ST' })).status, 200)
  await post({ email: 'sam@example.com', other: true })
  assert.deepEqual(people(saved()).map(({ joined, ...p }) => p), [{ email: 'sam@example.com', other: true, count: '2', car: 'Ford Focus ST', face: 'digital-solid', reading: 'boost' }])
  assert.match(summary(people(saved())), /^1 on the waitlist, 1 want.*\n1 said.*: 2 in total/)
  assert.doesNotMatch(saved(), /10\.0\.0/)
})
test('bad sign-ups are refused and robots are not saved', async () => {
  const was = saved()
  for (const body of [{ email: 'nope' }, { email: 5 }, {}, 'null', '{', { id: '../x' }, { email: `${'a'.repeat(260)}@b.co` }, { email: 'a@b.co\nx' }]) assert.equal((await post(body)).status, 400, JSON.stringify(body))
  assert.equal((await post({ email: 'bot@example.com', website: 'x' })).status, 200)
  assert.equal((await post({ email: 'a@b.co' }, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post({ email: 'a@b.co', car: 'x'.repeat(5000) })).status, 413)
  assert.equal((await fetch(`${base}/api/waitlist`)).status, 405)
  assert.equal(saved(), was)
})
test('one address cannot flood the list', async () => {
  const all = []; for (let i = 0; i < 12; i++) all.push((await post({ email: `f${i}@example.com` }, { 'CF-Connecting-IP': '9.9.9.9' })).status)
  assert.deepEqual(all, [...Array(10).fill(200), 429, 429])
})
test('leaving the list removes the answers too', () => {
  const r = without(saved(), 'sam@example.com')
  assert.ok(r.gone); assert.doesNotMatch(r.lines, /sam@|Focus/); assert.equal(people(r.lines).length, people(saved()).length - 1)
  assert.equal(without(saved(), 'who@example.com').gone, false)
})
test('a spreadsheet does not run what people typed', () => assert.match(csv([{ joined: '', email: '=x@y.z', car: '+1"', count: '1' }]), /"'=x@y\.z","1","'\+1"""/))
test('pages work and are ready for the public', async () => {
  for (const p of ['/', '/faces.html', '/how', '/waitlist.html', '/privacy.html']) {
    const r = await fetch(base + p), html = await r.text()
    assert.equal(r.status, 200, p); assert.doesNotMatch(html, /noindex|claude:/); assert.match(html, /name="waitlist" content="\/api\/waitlist"/); assert.match(html, /og:description" content="[^"]{20}/)
    for (const [, u] of html.matchAll(/(?:src|srcset|href)="([^"#:]+)[^"]*"/g)) if (!html.includes(`"${u}:`)) assert.equal((await fetch(new URL(u, `${base}/`))).status, 200, `${p} ${u}`)
  }
  assert.match(await (await fetch(`${base}/privacy.html`)).text(), /mailto:hi@example\.com/)
  assert.equal((await fetch(`${base}/share.jpg`)).status, 200)
})
test('nothing else is served', async () => {
  for (const p of ['/main.js', '/build.mjs', '/package.json', '/../server/server.mjs', '/%2e%2e/server/server.mjs', '/data/signups.jsonl', '/node_modules/esbuild/package.json', '//example.com']) assert.equal((await raw(p)).status, 404, p)
  const r = await raw('/faces.html', { Host: 'www.gilwerks.com' }); assert.equal(r.status, 301); assert.equal(r.headers.location, 'https://gilwerks.com/faces.html')
})
