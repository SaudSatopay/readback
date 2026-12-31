/**
 * Times the live site: from sending a message to a finished review, on the 20 "tune" requests. Uses a little credit.
 *
 *   npm run speed -- <folder with requests-PRIVATE.json> [site] [how many]
 *
 * One at a time, like a person. The site allows 20 AI requests in 10 minutes, so it waits when it is told to.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mask } from '../lib/mask'

const [folder, site = 'https://readback-rouge.vercel.app', many = '20'] = process.argv.slice(2)
if (!folder) throw new Error('Usage: npm run speed -- <folder with requests-PRIVATE.json> [site]')
const requests = (JSON.parse(readFileSync(join(folder, 'requests-PRIVATE.json'), 'utf8')) as { no: string; title: string; text: string; set: string }[]).filter(r => r.set === 'tune').slice(0, Number(many))

const seconds: number[] = []
let backup = 0
for (const r of requests) {
  const body = JSON.stringify({ message: mask(`${r.title}\n\n${r.text}`.slice(0, 6000)) })
  for (;;) {
    const from = performance.now()
    const answer = await fetch(`${site}/api/review`, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    if (answer.status === 429) { console.log('limit reached, waiting a minute'); await new Promise(x => setTimeout(x, 60_000)); continue }
    if (!answer.ok) throw new Error(`request ${r.no}: ${answer.status}`)
    const last = JSON.parse((await answer.text()).trim().split('\n').at(-1)!)
    seconds.push((performance.now() - from) / 1000)
    if (last.review?.mode !== 'ai') backup++
    console.log(`${seconds.length}/${requests.length} request ${r.no}: ${last.review?.mode}, ${seconds.at(-1)!.toFixed(1)} s`)
    break
  }
}
const sorted = [...seconds].sort((a, b) => a - b), half = sorted.length / 2
const median = (sorted[Math.floor(half - 0.5)] + sorted[Math.floor(half)]) / 2
console.log({ requests: seconds.length, median, slowest: sorted.at(-1), backup })
if (backup) throw new Error('Not saved: some answers came from backup mode')
// results.json holds the first test and stays as it was.
const old = JSON.parse(readFileSync('eval/results-2.json', 'utf8'))
writeFileSync('eval/results-2.json', `${JSON.stringify({ ...old, secondsMedian: median, secondsSlowest: sorted.at(-1), secondsRequests: seconds.length }, null, 2)}\n`)
