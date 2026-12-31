/** Runs the hard cases with the real AI. Costs credit:  npm run cases -- [--yes] [only these ids] */
import { writeFileSync } from 'node:fs'
import { mergeReply } from '../lib/merge'
import { countUsage } from '../lib/ai/client'
import { readReply } from '../lib/reply'
import { runReview } from '../lib/review'
import { newSession, view } from '../lib/session'
import type { Review } from '../lib/types'
import { CASES } from './cases'

const only = process.argv.slice(2).filter(a => !a.startsWith('--'))
const cases = CASES.filter(c => !only.length || only.includes(c.id))
console.log(`${cases.length} cases, about ${(cases.length * 0.016).toFixed(2)} US dollars.`)
if (!process.argv.includes('--yes')) process.exit(0)
let cost = 0
countUsage(u => { cost += (u.input * (u.model.includes('haiku') ? 0.1 : 4) + u.output * (u.model.includes('haiku') ? 0.5 : 20)) / 1e6 })

const out: { id: string; passed: boolean; problems: string[]; shows: string[]; reply: string }[] = []
const queue = [...cases]
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const first = await runReview(c.message, () => {})
    let last: Review = first, round = 1
    if (c.answer) {
      const v = view(newSession(c.message, first))
      const points = await readReply({
        reply: c.answer, sent: v.reply, settled: v.rows.filter(r => r.point?.kind === 'decision' && r.state === 'confirmed').map(r => ({ id: r.id, words: r.value })),
        extra: v.rows.filter(r => r.point?.kind === 'stated').map(r => ({ id: r.id, title: r.title, question: r.question ?? '', ...(r.state === 'confirmed' && { words: r.value }) })),
      })
      last = mergeReply(first, points, 2); round = 2
    }
    const v = view({ ...newSession(c.message, last), round })
    const problems = [...(first.mode === 'ai' ? [] : [`mode is ${first.mode}`]), ...c.check(last, first)]
    out.push({ id: c.id, passed: !problems.length, problems, reply: v.reply, shows: v.rows.filter(r => r.state !== 'missing').map(r => `${r.title}: ${r.updated ? 'updated' : r.state} “${r.state === 'confirmed' ? r.value : r.quote}”${r.maybe ? ` (maybe: ${r.maybe})` : ''}`) })
    console.log(problems.length ? 'FAIL' : 'ok  ', c.id, problems.join('; '))
  }
}))
out.sort((a, b) => cases.findIndex(c => c.id === a.id) - cases.findIndex(c => c.id === b.id))
console.log(`${out.filter(o => o.passed).length} of ${out.length} passed, ${(cost * 100).toFixed(1)} US cents`)
writeFileSync('.superpowers/run/cases.json', JSON.stringify(out, null, 1))
