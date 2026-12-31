/**
 * The accuracy test. Costs real credit.
 *
 *   npm run eval -- tune  <folder with requests-PRIVATE.json>
 *   npm run eval -- final <folder with requests-PRIVATE.json>
 *
 * Tune as often as needed on the 20 "tune" requests. Run "final" once, at the end.
 * The request texts stay outside this repository. Only labels and links are written here.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { countUsage, type Usage } from '../lib/ai/client'
import { DECISIONS } from '../lib/decisions'
import { runReview } from '../lib/review'
import { rulesOnly } from '../lib/rules-only'
import type { Label } from '../lib/types'
import { agreement, score, type Scored } from './score'

const PRICE: Record<string, [input: number, output: number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-6': [4, 20] } // US$ per million tokens
const TRUTH = { S: 'stated', U: 'unclear', N: 'not_stated' } as const
const AT_ONCE = 3

const [set, folder] = process.argv.slice(2)
if ((set !== 'tune' && set !== 'final') || !folder) throw new Error('Usage: npm run eval -- tune|final <folder with requests-PRIVATE.json>')
if (!process.env.ANTHROPIC_API_KEY) throw new Error('Add ANTHROPIC_API_KEY to .env.local first')
const out = join('eval', `predictions-${set}.json`)
if (set === 'final' && existsSync(out)) throw new Error(`${out} exists. The final set runs once. Tune on the other 20.`)

interface Request { no: string; title: string; text: string; set: string }
interface Prediction { no: string; mode: string; failed: string[]; seconds: number; cents: number; app: Record<string, Label>; rules: Record<string, Label> }

const requests = (JSON.parse(readFileSync(join(folder, 'requests-PRIVATE.json'), 'utf8')) as Request[]).filter(r => r.set === set)
const labels = readFileSync('eval/labels.csv', 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','))
  .map(([no, , decision, a, b]) => ({ no, decision, a, b }))

const blank = labels.filter(l => requests.some(r => r.no === l.no) && (!l.a || !l.b)).length
if (set === 'final' && blank) throw new Error(`${blank} labels are still empty. Finish labelling before the one final run.`)

const labelsOf = (points: { id: string; label: Label }[]) => Object.fromEntries(DECISIONS.map(d => [d.id, points.find(p => p.id === d.id)!.label]))
const cost = (u: Usage[]) => u.reduce((sum, x) => sum + (x.input * PRICE[x.model][0] + x.output * PRICE[x.model][1]) / 1e4, 0)

// Usage arrives without a request number, so cost is averaged over the whole run.
const used: Usage[] = []
countUsage(u => used.push(u))

const predictions: Prediction[] = []
const queue = [...requests]
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    const message = `${r.title}\n\n${r.text}`.slice(0, 6000)
    const from = performance.now()
    const review = await runReview(message, () => {})
    predictions.push({
      no: r.no, mode: review.mode, failed: review.failed ?? [], seconds: (performance.now() - from) / 1000, cents: 0,
      app: labelsOf(review.points.length ? review.points : rulesOnly('').points), rules: labelsOf(rulesOnly(message).points),
    })
    console.log(`${predictions.length}/${requests.length} request ${r.no}: ${review.mode}, ${predictions.at(-1)!.seconds.toFixed(1)} s`)
  }
}))
const cents = cost(used) / requests.length
predictions.forEach(p => { p.cents = cents })
predictions.sort((a, b) => Number(a.no) - Number(b.no))
writeFileSync(out, `${JSON.stringify(predictions, null, 1)}\n`)

const mine = labels.filter(l => predictions.some(p => p.no === l.no))
const agreed = mine.filter((l): l is typeof l & { a: keyof typeof TRUTH } => l.a in TRUTH && l.a === l.b)
const rows = (which: 'app' | 'rules'): Scored[] => agreed.map(l => ({ truth: TRUTH[l.a], app: predictions.find(p => p.no === l.no)![which][l.decision] }))
const people = agreement(mine.map(l => [l.a, l.b]))
const seconds = predictions.map(p => p.seconds).sort((a, b) => a - b)
const readback = score(rows('app')), rules = score(rows('rules'))

console.log({ set, requests: requests.length, people, scored: agreed.length, readback, rules, centsPerRequest: cents, secondsMedian: seconds[seconds.length >> 1], backupRuns: predictions.filter(p => p.mode !== 'ai').length })
console.log('Wrongly confirmed:', agreed.filter(l => l.a !== 'S' && predictions.find(p => p.no === l.no)!.app[l.decision] === 'confirmed').map(l => `${l.no}/${l.decision} (${l.a})`).join(', ') || 'none')
console.log('Asked although stated:', agreed.filter(l => l.a === 'S' && predictions.find(p => p.no === l.no)!.app[l.decision] !== 'confirmed').map(l => `${l.no}/${l.decision}`).join(', ') || 'none')

if (set === 'final') {
  const old = JSON.parse(readFileSync('eval/results.json', 'utf8'))
  const pair = (k: 'falseConfirmed' | 'gapsMissed' | 'overAsked') => ({ readback: readback[k], rules: rules[k] })
  writeFileSync('eval/results.json', `${JSON.stringify({
    ...old, date: new Date().toISOString().slice(0, 10), requests: requests.length, points: agreed.length, leftOut: mine.length - agreed.length,
    falseConfirmed: pair('falseConfirmed'), gapsMissed: pair('gapsMissed'), overAsked: pair('overAsked'), centsPerRequest: cents,
    secondsMedian: seconds[seconds.length >> 1],
  }, null, 2)}\n`)
}
