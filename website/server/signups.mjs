// Reads the waitlist. See SETUP.md for how to run it.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** One entry for each email address. Signing up again updates it, and empty answers never replace given ones. */
export function people(lines) {
  const byId = new Map(), byEmail = new Map()
  for (const line of lines.split('\n')) {
    let r; try { r = JSON.parse(line) } catch { continue }
    if (r.email) {
      const p = byEmail.get(r.email) ?? { email: r.email, joined: r.at, other: false, count: '', car: '', face: '', reading: '' }
      p.other = r.other; if (r.face) p.face = r.face; if (r.reading) p.reading = r.reading
      byEmail.set(r.email, p); byId.set(r.id, p)
    } else { const p = byId.get(r.id); if (p) { if (r.count) p.count = r.count; if (r.car) p.car = r.car } }
  }
  return [...byEmail.values()]
}
export function without(lines, email) {
  const all = lines.split('\n').filter(Boolean), ids = new Set()
  const parse = (l) => { try { return JSON.parse(l) } catch { return {} } }
  for (const l of all) { const r = parse(l); if (r.email === email) ids.add(r.id) }
  return { gone: ids.size > 0, lines: all.filter((l) => !ids.has(parse(l).id)).map((l) => `${l}\n`).join('') }
}
// A leading = + - @ would make a spreadsheet run the text as a formula.
const cell = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`
export const csv = (list) => [['joined', 'email', 'gauges', 'car', 'other products', 'face', 'reading'], ...list.map((p) => [p.joined, p.email, p.count, p.car, p.other ? 'yes' : 'no', p.face, p.reading])].map((r) => r.map(cell).join(',')).join('\n')
export function summary(list) {
  const tally = (key) => Object.entries(list.reduce((n, p) => (p[key] ? { ...n, [p[key]]: (n[p[key]] ?? 0) + 1 } : n), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(', ') || 'no answers yet'
  const said = list.filter((p) => p.count), total = said.reduce((n, p) => n + parseInt(p.count), 0)
  return `${list.length} on the waitlist, ${list.filter((p) => p.other).length} want to hear about other products too.
${said.length} said how many gauges they would want: ${total}${said.some((p) => p.count === '5+') ? ' or more' : ''} in total.
Faces: ${tally('face')}\nReadings: ${tally('reading')}\nCars: ${tally('car')}`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(process.env.DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), 'data'), 'signups.jsonl'), [what, who] = process.argv.slice(2)
  let lines = ''; try { lines = readFileSync(file, 'utf8') } catch (e) { if (e.code !== 'ENOENT') throw e }
  if (what === 'csv') console.log(csv(people(lines)))
  else if (what === 'remove' && who) {
    const r = without(lines, who.trim().toLowerCase())
    if (r.gone) { writeFileSync(`${file}.new`, r.lines, { mode: 0o600 }); renameSync(`${file}.new`, file) }
    console.log(r.gone ? `${who} is off the list.` : `${who} is not on the list.`)
  } else console.log(summary(people(lines)))
}
