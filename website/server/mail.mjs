// The two emails: a confirmation for someone who joins, and a daily summary for the owner. Off until SMTP_HOST is set.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { people, summary } from './signups.mjs'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const DEMO = 'https://gillygils.github.io/DigitalGauges/?demo'
/** The mail account is shared, and Google stops an account that sends too much. Sign-ups past this are saved without an email. */
const MOST_A_DAY = 500

/** Nothing a visitor typed goes in, so the form cannot be used to send someone else a message. */
export function welcome({ siteUrl, signature }) {
  const lines = [
    "Thanks for signing up. You'll get an email when the gauge is ready to order. Joining doesn't cost anything or commit you to buy.",
    "It's still a prototype, so there's no date yet. While you wait, you can design your own face in the demo.",
  ]
  const ask = 'Have a question, or an idea for a face? Just reply to this email.'
  const why = `You got this because someone joined the waitlist at gilwerks.com with this address. If that wasn't you, or you want to leave, reply with "remove" and you'll be taken off the list.`
  const font = 'font-family:Arial,Helvetica,sans-serif;', p = (t) => `<p style="margin:0 0 16px;${font}font-size:16px;line-height:1.55;color:#1c1c1c">${t}</p>`
  return {
    subject: "You're on the Gilwerks waitlist",
    text: `You're on the list.\n\n${lines.join('\n\n')}\n\nTry the demo: ${DEMO}\n\n${ask}\n\n- ${signature}\n\n${why}\nPrivacy: ${siteUrl}/privacy.html`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>You're on the Gilwerks waitlist</title></head>
<body style="margin:0;background:#ededea"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ededea"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:#ff6e00"><a href="${siteUrl}"><img src="${siteUrl}/share.jpg" width="600" alt="Gilwerks Gauges by Gils Customs" style="display:block;width:100%;height:auto;border:0"></a></td></tr>
<tr><td style="padding:30px 28px 26px"><p style="margin:0 0 14px;${font}font-size:28px;line-height:1.15;font-weight:bold;color:#000000">You're on the list.</p>${lines.map(p).join('')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td style="background:#ff6e00;border-radius:6px"><a href="${DEMO}" style="display:inline-block;padding:14px 24px;${font}font-size:16px;font-weight:bold;color:#000000;text-decoration:none">Design a face</a></td></tr></table>
${p(ask)}${p(`- ${esc(signature)}`)}</td></tr>
<tr><td style="background:#f5f5f2;padding:18px 28px"><p style="margin:0;${font}font-size:13px;line-height:1.5;color:#5c5c5c">${esc(why)} <a href="${siteUrl}/privacy.html" style="color:#5c5c5c">Privacy</a></p></td></tr>
</table></td></tr></table></body></html>`,
  }
}
export function digest(lines, since) {
  const all = people(lines), fresh = all.filter((x) => x.joined > since)
  if (!fresh.length) return null
  return { subject: `Gilwerks waitlist: ${fresh.length} new, ${all.length} in total`, text: `New since the last summary:\n${fresh.slice(0, 200).map((x) => `- ${[x.email, x.count && `wants ${x.count}`, x.car].filter(Boolean).join(', ')}`).join('\n')}${fresh.length > 200 ? `\n...and ${fresh.length - 200} more` : ''}\n\nEveryone so far:\n${summary(all)}` }
}

export function makeMail({ send, from, replyTo, owner, siteUrl, signature, dataDir, now = Date.now, log = console.error }) {
  const store = join(dataDir, 'signups.jsonl'), mark = join(dataDir, 'last-summary')
  const read = (f) => { try { return readFileSync(f, 'utf8') } catch (e) { if (e.code === 'ENOENT') return ''; throw e } }
  let day = '', sent = 0
  return {
    async welcome(to) {
      const today = new Date(now()).toDateString()
      if (today !== day) { day = today; sent = 0 }
      if (++sent > MOST_A_DAY) return sent === MOST_A_DAY + 1 && log('[mail] daily limit reached, sign-ups are saved without an email')
      try { await send({ from, to, replyTo, headers: { 'List-Unsubscribe': `<mailto:${replyTo}?subject=remove>`, 'Auto-Submitted': 'auto-replied' }, ...welcome({ siteUrl, signature }) }) } catch (e) { log('[mail] confirmation not sent:', e.message) }
    },
    /** Called every few minutes. Sends once a day, from 8 in the morning, and only when someone joined. */
    async summary() {
      const t = new Date(now()), last = read(mark).trim()
      if (t.getHours() < 8 || (last && new Date(last).toDateString() === t.toDateString())) return
      const mail = digest(read(store), last)
      if (!mail) return
      try { await send({ from, to: owner, ...mail }); writeFileSync(mark, t.toISOString(), { mode: 0o600 }) } catch (e) { log('[mail] summary not sent:', e.message) }
    },
  }
}

export async function mailFromEnv(env, { dataDir, siteUrl }) {
  if (!env.SMTP_HOST) return null
  const { default: nodemailer } = await import('nodemailer')
  const port = Number(env.SMTP_PORT) || 587, address = env.CONTACT_EMAIL || env.SMTP_USER
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } })
  transport.verify().then(() => console.log('[mail] ready'), (e) => console.error('[mail] the mail account does not work:', e.message))
  return makeMail({ send: (m) => transport.sendMail(m), from: { name: 'Gilwerks', address }, replyTo: address, owner: env.SUMMARY_TO || address, siteUrl, signature: env.SIGNATURE || 'Gils Customs', dataDir })
}
