/** Counts the published answers and labels again, so that nobody has to trust the totals. Needs no key. */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { cells, tally } from '@/eval/cells'
import kinds3 from '@/eval/kinds-3.json'
import kinds4 from '@/eval/kinds-4.json'
import first from '@/eval/predictions-final.json'
import second from '@/eval/predictions-second.json'
import fourth from '@/eval/predictions-fourth.json'
import third from '@/eval/predictions-third.json'
import one from '@/eval/results.json'
import two from '@/eval/results-2.json'
import three from '@/eval/results-3.json'
import four from '@/eval/results-4.json'
import type { Run } from '@/eval/score'

const read = (file: string) => readFileSync(new URL(`../eval/${file}.csv`, import.meta.url), 'utf8')

test.each([
  ['first', 'labels', first, 'final', one], ['second', 'labels-2', second, 'second', two], ['third', 'labels-3', third, 'third', three], ['fourth', 'labels-4', fourth, 'fourth', four],
])('the %s test: every label adds up to the published result', (_, file, runs, set, result) => {
  const lines = cells(read(file), runs as unknown as Run[], set), n = tally(lines)
  expect(lines).toHaveLength(result.requests)
  expect({ confirmed: n.right + n.wrong, wrong: n.wrong, gaps: n.open + n.wrong, said: n.right + n.asked, asked: n.asked }).toEqual(result.counts)
  expect(n.split).toBe(result.leftOut)
})
test.each([['third', 'labels-3', third, three, kinds3], ['fourth', 'labels-4', fourth, four, kinds4]])('the %s test: other requests add up too, and every request says what kind of job it was', (set, file, runs, result, kinds) => {
  const lines = cells(read(file), runs as unknown as Run[], set), sum = (of: 'stated' | 'kept') => lines.reduce((n, l) => n + l.requests![of], 0)
  expect({ stated: sum('stated'), kept: sum('kept') }).toEqual(result.requestsKept)
  expect(Object.keys(kinds)).toEqual(lines.map(l => l.no))
})
