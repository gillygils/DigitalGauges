import { test } from 'node:test'
import assert from 'node:assert'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import nodemailer from 'nodemailer'
import { makeServer } from './server.mjs'
import { makeMail } from './mail.mjs'

const setup = (over = {}) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'gilwerks-')), sent = []
  const mail = makeMail({ send: async (m) => void sent.push(m), from: { name: 'Gilwerks', address: 'hi@example.com' }, replyTo: 'hi@example.com', owner: 'me@example.com', siteUrl: 'https://gilwerks.com', signature: 'Sam', dataDir, log: () => {}, ...over })
  return { dataDir, sent, mail }
}
test('a new sign-up gets one email, and signing up again sends nothing', async () => {
  const { dataDir, sent, mail } = setup(), server = makeServer({ dataDir, mail })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const join_ = (body) => fetch(`http://127.0.0.1:${server.address().port}/api/waitlist`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  for (const body of [{ email: 'a@example.com', face: '<b>spam</b>' }, { email: 'A@example.com ' }, { email: 'bot@example.com', website: 'x' }, { email: 'nope' }]) await join_(body)
  await new Promise((r) => setTimeout(r, 50)); server.close()
  assert.deepEqual(sent.map((m) => m.to), ['a@example.com'])
  assert.doesNotMatch(sent[0].html + sent[0].text, /spam/)
  const raw = String((await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(sent[0])).message)
  assert.match(raw, /From: Gilwerks <hi@example\.com>/); assert.match(raw, /List-Unsubscribe: <mailto:hi@example\.com\?subject=remove>/)
})
test('a sign-up is saved and answered when the email fails', async () => {
  const { dataDir, mail } = setup({ send: async () => { throw new Error('down') } }), server = makeServer({ dataDir, mail })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/waitlist`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"a@example.com"}' }); server.close()
  assert.equal(res.status, 200); assert.match(readFileSync(join(dataDir, 'signups.jsonl'), 'utf8'), /a@example\.com/)
})
test('one summary a day, only when someone joined', async () => {
  let t = new Date(2027, 0, 4, 7, 0).getTime()
  const { dataDir, sent, mail } = setup({ now: () => t }), file = join(dataDir, 'signups.jsonl')
  const add = (id, email) => writeFileSync(file, `${JSON.stringify({ id, email, at: new Date(t).toISOString() })}\n`, { flag: 'a' })
  await mail.summary(); add('1', 'a@example.com'); await mail.summary(); assert.equal(sent.length, 0, 'before 8')
  t += 2 * 3600e3; await mail.summary(); await mail.summary(); assert.equal(sent.length, 1)
  t += 24 * 3600e3; await mail.summary(); assert.equal(sent.length, 1, 'nobody new')
  add('2', 'b@example.com'); t += 60e3; await mail.summary(); assert.equal(sent.length, 2)
  assert.match(sent[1].subject, /1 new, 2 in total/); assert.doesNotMatch(sent[1].text, /- a@example/); assert.equal(sent[1].to, 'me@example.com')
})
test('confirmations stop at the daily limit', async () => { const { sent, mail } = setup(); for (let i = 0; i < 510; i++) await mail.welcome('a@example.com'); assert.equal(sent.length, 500) })
