/**
 * Do five readers earn their cost? Compares one, three and five readers on the same messages. Costs credit.
 *
 *   npm run compare -- <folder with requests-PRIVATE.json> [tune|final|all] [--yes]
 *
 * Without --yes it only prints what it would spend. The 60 requests were seen during development,
 * so this shows differences between set-ups. It is not a new accuracy result.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { callClaude, CHECKER_MODEL, countUsage, READ_ONLY, wrap, type Usage } from '../lib/ai/client'
import { readAll } from '../lib/ai/readers'
import { DECISIONS } from '../lib/decisions'
import { mask } from '../lib/mask'
import { ownWords } from '../lib/quoted'
import { rulesOnly } from '../lib/rules-only'
import type { DecisionId, Label } from '../lib/types'
import { interval, join as match, score } from './score'
import { labelWith, quantile, VARIANTS } from './variants'

const PRICE: Record<string, [number, number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-6': [4, 20] }
const [folder, which = 'tune'] = process.argv.slice(2).filter(a => !a.startsWith('--'))
if (!folder) throw new Error('Usage: npm run compare -- <folder> [tune|final|all] [--yes]')
const requests = (JSON.parse(readFileSync(join(folder, 'requests-PRIVATE.json'), 'utf8')) as { no: string; title: string; text: string; set: string }[]).filter(r => which === 'all' || r.set === which)
const checks = VARIANTS.filter(v => v.checked).length
console.log(`${requests.length} requests, ${requests.length * (5 + checks + 1)} AI calls, about ${(requests.length * 0.035).toFixed(2)} and at most ${(requests.length * 0.07).toFixed(2)} US dollars, about ${Math.ceil(requests.length / 3 * 12 / 60)} minutes.`)
if (!process.argv.includes('--yes')) process.exit(0)

const [, ...lines] = readFileSync('eval/labels.csv', 'utf8').trim().split(/\r?\n/).map(l => l.split(','))
const labels = lines.map(([no, , decision, a, b]) => ({ no, decision, a, b }))
const cents = (u: Usage[]) => u.reduce((s, x) => s + (x.input * PRICE[x.model][0] + x.output * PRICE[x.model][1]) / 1e4, 0)
let used: Usage[] = []
countUsage(u => used.push(u))

/** One strong model, one prompt, no quotes checked by code. What most tools would do. */
const Direct = z.object(Object.fromEntries(DECISIONS.map(d => [d.id, z.enum(['confirmed', 'unclear', 'missing'])])))
const direct = (message: string) => callClaude({
  model: CHECKER_MODEL, schema: Direct, user: wrap('client_message', message),
  system: `A client sent this website request. For each point, say if the client's words settle it (confirmed), touch on it but leave room (unclear), or don't mention it (missing). Judge the words, not what is likely.\n\n${READ_ONLY}\n\n${DECISIONS.map(d => `- ${d.id}: ${d.reader}`).join('\n')}`,
})

const names = ['simple word rules', 'one strong model, one prompt', ...VARIANTS.map(v => v.name)]
const runs: Record<string, { no: string; mode: string; app: Record<string, Label>; rules: Record<string, Label> }[]> = Object.fromEntries(names.map(n => [n, []]))
const time: Record<string, number[]> = Object.fromEntries(names.map(n => [n, []])), spent: Record<string, number> = Object.fromEntries(names.map(n => [n, 0]))
let failed = 0
// One at a time, so that every cost belongs to one set-up.
for (const r of requests) {
  const message = ownWords(mask(`${r.title}\n\n${r.text}`.slice(0, 6000)))
  const add = (name: string, app: Record<string, Label>, seconds: number, cost: number) => { runs[name].push({ no: r.no, mode: 'ai', app, rules: {} }); time[name].push(seconds); spent[name] += cost }
  const timed = async <T,>(work: () => Promise<T>) => { used = []; const from = performance.now(); const value = await work(); return { value, seconds: (performance.now() - from) / 1000, cost: cents(used) } }
  try {
    add(names[0], Object.fromEntries(rulesOnly(message).points.map(p => [p.id, p.label])), 0, 0)
    const one = await timed(() => direct(message))
    add(names[1], Object.fromEntries(Object.entries(one.value).map(([id, l]) => [id, (l === 'missing' ? 'open' : l) as Label])), one.seconds, one.cost)
    const read = await timed(() => readAll(message, () => {}))
    for (const v of VARIANTS) {
      const got = await timed(() => labelWith(v, read.value, message))
      add(v.name, got.value as Record<DecisionId, Label>, read.seconds + got.seconds, read.cost * v.readers.length / 5 + got.cost)
    }
  } catch (error) { failed++; console.log(`request ${r.no} failed: ${error instanceof Error ? error.message : 'unknown'}`) }
}
const table = names.map(name => {
  const j = match(labels, runs[name]), s = score(j.app)
  const confirmed = j.app.filter(x => x.app === 'confirmed'), wrong = confirmed.filter(x => x.truth !== 'stated').length, said = j.app.filter(x => x.truth === 'stated')
  return {
    name, requests: runs[name].length, points: j.agreed.length, confirmed: confirmed.length, wrong, wrongInterval: interval(wrong, confirmed.length), falseConfirmed: s.falseConfirmed,
    said: said.length, unresolved: said.filter(x => x.app !== 'confirmed').length, overAsked: s.overAsked, secondsMedian: quantile(time[name], 0.5), seconds95: quantile(time[name], 0.95), cents: spent[name] / Math.max(1, runs[name].length),
  }
})
console.table(table.map(t => ({ setup: t.name, 'wrong / confirmed': `${t.wrong}/${t.confirmed}`, 'unresolved / said': `${t.unresolved}/${t.said}`, 'p50 s': t.secondsMedian.toFixed(1), 'p95 s': t.seconds95.toFixed(1), cents: t.cents.toFixed(2) })))
mkdirSync('eval/experiments', { recursive: true })
const file = `eval/experiments/readers-${new Date().toISOString().slice(0, 10)}-${which}.json`
writeFileSync(file, `${JSON.stringify({ date: new Date().toISOString(), set: which, failed, note: 'These requests were seen during development. Compare the rows with each other, not with the published accuracy.', table }, null, 2)}\n`)
console.log('saved', file)
