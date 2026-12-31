/**
 * Runs the three examples through the real AI and saves the results, so they always open.
 * Costs about three requests. Run: npm run samples -- [only these]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { runReview } from '../lib/review'

const only = process.argv.slice(2)
for (const id of ['vague', 'typical', 'detailed'].filter(x => !only.length || only.includes(x))) {
  const file = `data/samples/${id}.json`
  const sample = JSON.parse(readFileSync(file, 'utf8'))
  const review = await runReview(sample.message, () => {})
  if (review.mode !== 'ai' || review.failed) throw new Error(`${id}: the AI did not finish, nothing saved`)
  writeFileSync(file, `${JSON.stringify({ ...sample, review: { ...review, mode: 'saved' } }, null, 2)}\n`)
  console.log(id, review.points.map(p => `${p.id}=${p.label}`).join(' '))
}
