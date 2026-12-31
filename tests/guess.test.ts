import { expect, test } from 'vitest'
import { extremes } from '@/lib/extremes'
import { scoreGuess } from '@/lib/guess'
import type { DecisionId, Label, Point, ReaderId, Review } from '@/lib/types'

const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
const p = (id: DecisionId, label: Label, answers: (string | number)[], quote: string | null = null): Point => ({
  id, kind: 'decision', title: id, label, category: null, quote, span: null, question: null, trace: null,
  answers: answers.map((a, i) => ({ reader: READERS[i], answer: String(a) })),
})
const review = (...points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })
const rest = [
  p('deadline', 'open', [14, 21, 14, 28, 14]), p('payments', 'open', ['no', 'no', 'yes', 'no', 'no']),
  p('enquiry_form', 'assumed', ['yes', 'yes', 'yes', 'yes', 'yes']), p('self_edit', 'open', ['no', 'yes', 'no', 'no', 'no']),
]

test('a guess counts as said only when the client’s words confirm it', () => {
  const r = review(p('pages', 'assumed', [5]), p('deadline', 'confirmed', [1], 'by Friday'), p('revisions', 'unclear', [2], 'a few changes'))
  expect(scoreGuess({ pages: '5', deadline: '1', revisions: '2' }, r)).toEqual([
    { id: 'deadline', guess: '1', saidByClient: true }, { id: 'pages', guess: '5', saidByClient: false }, { id: 'revisions', guess: '2', saidByClient: false },
  ])
})
test('skipped guesses are left out', () => {
  expect(scoreGuess({}, review(p('pages', 'open', [5])))).toEqual([])
  expect(scoreGuess({ pages: '' }, review(p('pages', 'open', [5])))).toEqual([])
})

test('the two sites take the lowest and highest answers', () => {
  expect(extremes(review(p('pages', 'open', [1, 3, 5, 5, 5]), ...rest))).toEqual({
    small: { pages: 1, days: 14, payments: false, form: true, selfEdit: false },
    large: { pages: 5, days: 28, payments: true, form: true, selfEdit: true },
  })
})
test('a range the client wrote stretches the sites, even when all readers picked one number', () => {
  const got = extremes(review(p('pages', 'unclear', [5, 5, 5, 5, 5], '5–10 page website'), ...rest))!
  expect([got.small.pages, got.large.pages]).toEqual([5, 10])
})
test('a confirmed point is the same in both sites', () => {
  const got = extremes(review(p('pages', 'confirmed', [6, 6, 6, 6, 4], '6 pages'), ...rest))!
  expect([got.small.pages, got.large.pages]).toEqual([6, 6])
})
test('no drawing when both sites would match, or nobody answered', () => {
  const same = [p('pages', 'assumed', [5]), p('deadline', 'assumed', [14]), p('payments', 'assumed', ['no']), p('enquiry_form', 'assumed', ['yes']), p('self_edit', 'assumed', ['no'])]
  expect(extremes(review(...same))).toBeNull()
  expect(extremes(review(p('pages', 'open', [])))).toBeNull()
})
