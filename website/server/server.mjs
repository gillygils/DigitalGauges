// The gilwerks.com server: sends the pages in ../home and keeps the waitlist. It needs Node 20 or newer, and nodemailer to send emails.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { appendFile, readFile } from 'node:fs/promises'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { people } from './signups.mjs'
import { mailFromEnv } from './mail.mjs'

const HOME = join(dirname(fileURLToPath(import.meta.url)), '../home')
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }
const EMAIL = /^[^\s@<>"(),:;]+@[^\s@<>"(),:;]+\.[^\s@<>"(),:;]+$/
const WINDOW = 10 * 60 * 1000, MOST = 10   // requests from one address in ten minutes
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '')
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** Only what the pages need is served: not the sources, and nothing outside this list. */
function load({ siteUrl, contact }) {
  const files = new Map()
  const names = [...readdirSync(HOME).filter((f) => /\.(html|css|jpg)$/.test(f) || /^(nav|page|.*-page)\.js$/.test(f)), ...readdirSync(join(HOME, 'fonts')).map((f) => `fonts/${f}`)]
  for (const name of names) {
    const type = TYPES[extname(name)]
    if (!type) continue
    let body = readFileSync(join(HOME, name))
    if (name.endsWith('.html')) {
      let html = String(body)
      const title = html.match(/<title>(.*?)<\/title>/)[1], about = html.match(/<meta name="description" content="(.*?)">/)?.[1] ?? ''
      const url = `${siteUrl}/${name === 'index.html' ? '' : name}`
      html = html.replace(/<meta name="(robots|claude:search)"[^>]*>\n?/g, '').replace('</head>', () => `<link rel="canonical" href="${url}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${about}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${siteUrl}/share.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="waitlist" content="/api/waitlist"></head>`)
      if (contact) html = html.replace(/<!--contact-->.*?<!--\/contact-->/g, () => `<a href="mailto:${esc(contact)}">${esc(contact)}</a>`)
      body = Buffer.from(html)
    }
    files.set(`/${name}`, { body, type, cache: name.startsWith('fonts/') ? 'public, max-age=2592000' : 'no-cache' })
  }
  files.set('/', files.get('/index.html'))
  return files
}

export function makeServer({ dataDir, siteUrl = 'https://gilwerks.com', contact = '', mail = null, now = Date.now }) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const store = join(dataDir, 'signups.jsonl'), files = load({ siteUrl, contact }), host = new URL(siteUrl).host
  const seen = new Map()
  const tooMany = (ip) => {
    const t = now()
    if (seen.size > 5000) for (const [k, v] of seen) if (t - v.at(-1) > WINDOW) seen.delete(k)
    const recent = (seen.get(ip) ?? []).filter((x) => t - x < WINDOW)
    recent.push(t); seen.set(ip, recent.slice(-MOST - 1))
    return recent.length > MOST
  }
  const save = (record) => appendFile(store, `${JSON.stringify(record)}\n`, { mode: 0o600, flush: true })

  async function join_(req, res) {
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)) }
    if (req.method !== 'POST') return send(405, { error: 'Use POST.' })
    // Other sites cannot send this type without asking first, and are never told yes.
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return send(415, { error: 'Send JSON.' })
    // Cloudflare says who is asking. The address is only counted here, in memory, and never saved.
    if (tooMany(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress)) return send(429, { error: 'Too many tries. Wait a few minutes.' })
    let size = 0; const parts = []
    for await (const part of req) { size += part.length; if (size > 4096) { res.setHeader('Connection', 'close'); return send(413, { error: 'Too long.' }) } parts.push(part) }
    let b
    try { b = JSON.parse(Buffer.concat(parts)) } catch { return send(400, { error: 'Not JSON.' }) }
    if (!b || typeof b !== 'object') return send(400, { error: 'Not JSON.' })
    const at = new Date(now()).toISOString()
    // The two questions after signing up. The id was given to this visitor only.
    if (b.id !== undefined) {
      if (typeof b.id !== 'string' || !/^[\w-]{22}$/.test(b.id)) return send(400, { error: 'Unknown sign-up.' })
      const count = ['1', '2', '3', '4', '5+'].includes(b.count) ? b.count : ''
      await save({ id: b.id, at, count, car: text(b.car, 120) })
      return send(200, { ok: true })
    }
    const id = randomBytes(16).toString('base64url')
    if (b.website) return send(200, { ok: true, id })   // a robot filled in the hidden box
    const email = text(b.email, 255).toLowerCase()
    if (email.length > 254 || !EMAIL.test(email)) return send(400, { error: 'Enter an email address, such as name@example.com.' })
    // Only the first time, so that nobody can fill someone's inbox by signing them up again and again.
    const isNew = mail && !people(await readFile(store, 'utf8').catch(() => '')).some((p) => p.email === email)
    await save({ id, at, email, other: b.other === true, face: text(b.face, 40), reading: text(b.reading, 40) })
    send(200, { ok: true, id })
    if (isNew) mail.welcome(email)
  }

  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    try {
      const path = req.url.split('?')[0]
      if (path === '/healthz') return res.end('ok')
      if (req.headers.host === `www.${host}`) { res.writeHead(301, { Location: siteUrl + (path.startsWith('//') ? '/' : path) }); return res.end() }
      if (path === '/api/waitlist') return await join_(req, res)
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
      if (path === '/robots.txt') { res.setHeader('Content-Type', 'text/plain'); return res.end('User-agent: *\nDisallow: /api/\n') }
      const file = files.get(path) ?? files.get(`${path}.html`)
      if (!file) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><title>Not found</title><p style="font:20px sans-serif;margin:40px">That page is not here. <a href="/">Go to the home page</a></p>') }
      res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length, 'Cache-Control': file.cache })
      res.end(req.method === 'HEAD' ? undefined : file.body)
    } catch (e) {
      console.error('[gilwerks]', e.message)
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end('{"error":"Not saved."}')
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { PORT = '3000', HOST = '0.0.0.0', DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'data'), SITE_URL = 'https://gilwerks.com', CONTACT_EMAIL } = process.env
  const mail = await mailFromEnv(process.env, { dataDir: DATA_DIR, siteUrl: SITE_URL })
  if (mail) setInterval(() => mail.summary(), 5 * 60 * 1000)
  makeServer({ dataDir: DATA_DIR, siteUrl: SITE_URL, contact: CONTACT_EMAIL, mail }).listen(Number(PORT), HOST, () => console.log(`gilwerks.com is running on port ${PORT}`))
}
