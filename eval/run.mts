/**
 * The accuracy test. Costs real credit.
 *
 *   npm run eval -- tune  <folder with requests-PRIVATE.json>
 *   npm run eval -- final <folder with requests-PRIVATE.json>
 *   npm run eval -- second <folder with requests-PRIVATE-2.json>
 *   npm run eval -- third <folder with requests-PRIVATE-3.json and stated-PRIVATE-3.json>
 *   npm run eval -- fourth <folder with requests-PRIVATE-4.json and stated-PRIVATE-4.json>
 *
 * Tune as often as needed on the 20 "tune" requests. Run "final" and "second" once each.
 * "second" holds 40 newer requests, for the version after the audit of 31 December. Its result goes to results-2.json, so results.json keeps the first one.
 * "third" holds 25 more, for the version after four judges tried the site. It also counts how many stated requests reach the brief.
 * "fourth" holds another 25, for the version that also checks contradictions and reads lists.
 * Speed is measured on the live site by speed.mts, not here.
 * The request texts stay outside this repository. Only labels and links are written here.
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { countUsage, type Usage } from '../lib/ai/client'
import { DECISIONS } from '../lib/decisions'
import { runReview } from '../lib/review'
import { rulesOnly } from '../lib/rules-only'
import type { Label } from '../lib/types'
import { agreement, bothFound, join as match, kept, problems, score } from './score'

const PRICE: Record<string, [input: number, output: number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-6': [4, 20] } // US$ per million tokens
const AT_ONCE = 3

const [set, folder] = process.argv.slice(2)
if (!['tune', 'final', 'second', 'third', 'fourth'].includes(set) || !folder) throw new Error('Usage: npm run eval -- tune|final|second|third|fourth <folder with the requests>')
const once = set !== 'tune', n = { second: '-2', third: '-3', fourth: '-4' }[set] ?? '', listsRequests = set === 'third' || set === 'fourth', [texts, truth] = [`requests-PRIVATE${n}.json`, `eval/labels${n}.csv`]
/** What the client states beyond the ten points, by request, as two labellers listed it. Holds the client's words, so it stays private. */
const stated: Record<string, [string[], string[]]> = listsRequests ? JSON.parse(readFileSync(join(folder, `stated-PRIVATE${n}.json`), 'utf8')) : {}
if (!process.env.ANTHROPIC_API_KEY) throw new Error('Add ANTHROPIC_API_KEY to .env.local first')
const out = join('eval', `predictions-${set}.json`)
if (once && existsSync(out)) throw new Error(`${out} exists. This set runs once. Tune on the 20 tuning requests.`)

interface Request { no: string; title: string; text: string; set: string }
interface Prediction { no: string; mode: string; failed: string[]; seconds: number; cents: number; app: Record<string, Label>; rules: Record<string, Label>; /** Stated requests, and how many reached the brief. */ requests?: { stated: number; kept: number } }

/** The exact code that was tested. Uncommitted changes would make the result impossible to repeat. */
const version = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
if (once && execSync('git status --porcelain -- lib app', { encoding: 'utf8' }).trim()) throw new Error('Commit lib and app first, so the result belongs to one version')

const requests = (JSON.parse(readFileSync(join(folder, texts), 'utf8')) as Request[]).filter(r => r.set === set)
const [head, ...lines] = readFileSync(truth, 'utf8').trim().split(/\r?\n/).map(l => l.split(','))
/** Who labelled: "person 1" and "person 2", or the names of two AI models. Printed next to the results. */
const labelledBy = head.slice(3, 5)
const labels = lines
  .map(([no, , decision, a, b]) => ({ no, decision, a, b }))

// Check the labels before spending anything.
const early = problems(match(labels, requests.map(r => ({ no: r.no, mode: 'ai', app: {}, rules: {} }))), requests.map(r => ({ no: r.no, mode: 'ai', app: {}, rules: {} })))
if (early.length && once) throw new Error(`Not ready for the one final run: ${early.join('; ')}`)

const labelsOf = (points: { id: string; label: Label }[]) => Object.fromEntries(DECISIONS.map(d => [d.id, points.find(p => p.id === d.id)?.label ?? 'open']))
const cost = (u: Usage[]) => u.reduce((sum, x) => sum + (x.input * PRICE[x.model][0] + x.output * PRICE[x.model][1]) / 1e4, 0)

// Usage arrives without a request number, so cost is averaged over the whole run.
const used: Usage[] = []
countUsage(u => used.push(u))

const predictions: Prediction[] = []
/** The whole briefs, with the clients' words. They go to the private folder, so mistakes can be studied without a second run. */
const briefs: Record<string, unknown> = {}
const queue = [...requests]
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    const message = `${r.title}\n\n${r.text}`.slice(0, 6000)
    const from = performance.now()
    const review = await runReview(message, () => {})
    briefs[r.no] = review
    const asked = stated[r.no] && bothFound(...stated[r.no]), lines = review.points.filter(p => p.kind !== 'vague' && p.quote).map(p => `${p.title} ${p.quote}`)
    predictions.push({
      no: r.no, mode: review.mode, failed: review.failed ?? [], seconds: (performance.now() - from) / 1000, cents: 0,
      app: labelsOf(review.points.length ? review.points : rulesOnly('').points), rules: labelsOf(rulesOnly(message).points),
      ...(asked && { requests: { stated: asked.length, kept: asked.filter(x => kept(x, lines)).length } }),
    })
    console.log(`${predictions.length}/${requests.length} request ${r.no}: ${review.mode}, ${predictions.at(-1)!.seconds.toFixed(1)} s`)
  }
}))
writeFileSync(join(folder, `reviews-PRIVATE-${set}.json`), JSON.stringify(briefs, null, 1))
const cents = cost(used) / requests.length
predictions.forEach(p => { p.cents = cents })
predictions.sort((a, b) => Number(a.no) - Number(b.no))

const joined = match(labels, predictions)
const { mine, agreed } = joined
const labellers = agreement(mine.map(l => [l.a, l.b]))
const seconds = predictions.map(p => p.seconds).sort((a, b) => a - b)
const readback = score(joined.app), rules = score(joined.rules)

const wrong = problems(joined, predictions)
// A broken run shows no scores. Otherwise a repeat would no longer be the first look.
if (!once || !wrong.length) console.log({ set, labelledBy, requests: requests.length, labellers, scored: agreed.length, readback, rules, centsPerRequest: cents, secondsMedian: seconds[seconds.length >> 1], backupRuns: predictions.filter(p => p.mode !== 'ai').length })
// Mistakes are listed only for the tuning set. Seeing them for the final set would invite tuning on it.
if (set === 'tune') {
  console.log('Wrongly confirmed:', agreed.filter(l => l.a !== 'S' && predictions.find(p => String(p.no) === String(l.no))!.app[l.decision] === 'confirmed').map(l => `${l.no}/${l.decision} (${l.a})`).join(', ') || 'none')
  console.log('Asked although stated:', agreed.filter(l => l.a === 'S' && predictions.find(p => String(p.no) === String(l.no))!.app[l.decision] !== 'confirmed').map(l => `${l.no}/${l.decision}`).join(', ') || 'none')
}

if (wrong.length) console.log(`NOT PUBLISHED: ${wrong.join('; ')}`)
// A run that failed doesn't use up the one final run.
if (!wrong.length || set === 'tune') writeFileSync(out, `${JSON.stringify(predictions, null, 1)}\n`)
if (once && !wrong.length) {
  const old = JSON.parse(readFileSync(`eval/results${{ third: '-2', fourth: '-3' }[set] ?? ''}.json`, 'utf8'))
  const sum = (k: 'stated' | 'kept') => predictions.reduce((t, p) => t + (p.requests?.[k] ?? 0), 0)
  const requestsKept = listsRequests && { stated: sum('stated'), kept: sum('kept') }
  const by = joined.app, wrongOnes = by.filter(x => x.app === 'confirmed' && x.truth !== 'stated').length
  const counts = {
    confirmed: by.filter(x => x.app === 'confirmed').length, wrong: wrongOnes, gaps: by.filter(x => x.truth !== 'stated').length,
    said: by.filter(x => x.truth === 'stated').length, asked: by.filter(x => x.truth === 'stated' && x.app !== 'confirmed').length,
  }
  const pair = (k: 'falseConfirmed' | 'gapsMissed' | 'overAsked') => ({ readback: readback[k], rules: rules[k] })
  writeFileSync(`eval/results${n}.json`, `${JSON.stringify({
    ...old, ...(requestsKept && { requestsKept }), ...(n && { version, secondsMedian: null, secondsSlowest: null, secondsRequests: null }), date: new Date().toISOString().slice(0, 10), set, requests: requests.length, points: agreed.length, leftOut: joined.leftOut, labelledBy, counts,
    falseConfirmed: pair('falseConfirmed'), gapsMissed: pair('gapsMissed'), overAsked: pair('overAsked'), centsPerRequest: cents, centsRequests: requests.length,
  }, null, 2)}\n`)
}
