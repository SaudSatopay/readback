/** Runs the client answers in replies.ts and replies-fresh.ts with the real AI. Costs credit:  npm run replies -- [--yes] [--fresh] [only these ids] */
import { writeFileSync } from 'node:fs'
import { countUsage } from '../lib/ai/client'
import { readAnswer } from '../lib/reply'
import { afterReply, view } from '../lib/session'
import { withReplyWords } from '../lib/request'
import { problems, REPLIES, start } from './replies'
import { FRESH } from './replies-fresh'

const only = process.argv.slice(2).filter(a => !a.startsWith('--'))
const cases = (process.argv.includes('--fresh') ? FRESH : REPLIES).filter(c => !only.length || only.includes(c.id))
console.log(`${cases.length} answers, about ${(cases.length * 0.012).toFixed(2)} US dollars.`)
if (!process.argv.includes('--yes')) process.exit(0)
let cost = 0
countUsage(u => { cost += (u.input * (u.model.includes('haiku') ? 0.1 : 4) + u.output * (u.model.includes('haiku') ? 0.5 : 20)) / 1e6 })

const out: { id: string; problems: string[]; reply: string; shows: string[]; unused: string[]; seconds: number }[] = []
const queue = [...cases]
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const s = start(c.before), rows = view(s).rows, from = performance.now()
    try {
      const { points, unused } = await readAnswer({
        reply: c.reply, sent: view(s).reply, settled: rows.filter(r => r.point?.kind === 'decision' && r.state === 'confirmed').map(r => ({ id: r.id, words: r.value })),
        extra: rows.filter(r => r.point?.kind === 'stated').map(r => ({ id: r.id, title: r.title, question: r.question ?? '', words: r.value })),
      })
      const after = { ...s, ...afterReply(s, withReplyWords(points, c.reply)) }
      out.push({
        id: c.id, problems: problems(c, after), reply: c.reply, unused: unused.map(u => c.reply.slice(u.start, u.end)), seconds: (performance.now() - from) / 1000,
        shows: view(after).rows.filter(r => r.state !== 'missing').map(r => `${r.title}: ${r.updated ? 'updated' : r.state} “${r.state === 'confirmed' ? r.value : r.quote}”${r.maybe ? ` (maybe: ${r.maybe})` : ''}${r.question ? ` asks: ${r.question}` : ''}`),
      })
    } catch (error) { out.push({ id: c.id, problems: [`failed: ${error instanceof Error ? error.message : 'unknown'}`], reply: c.reply, shows: [], unused: [], seconds: 0 }) }
  }
}))
out.sort((a, b) => cases.findIndex(c => c.id === a.id) - cases.findIndex(c => c.id === b.id))
for (const o of out) if (o.problems.length) console.log(`FAIL ${o.id}: ${o.problems.join('; ')}`)
const seconds = out.map(o => o.seconds).sort((a, b) => a - b)
console.log(`${out.filter(o => !o.problems.length).length} of ${out.length} passed, ${(cost * 100).toFixed(1)} US cents, ${seconds[seconds.length >> 1]?.toFixed(1)} s in the middle case, ${seconds.at(-1)?.toFixed(1)} at most`)
writeFileSync(`.superpowers/run/replies${process.argv.includes('--fresh') ? '-fresh' : ''}.json`, JSON.stringify(out, null, 1))
