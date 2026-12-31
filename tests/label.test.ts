import { describe, expect, test } from 'vitest'
import { isRange, labelDecision, pickQuote } from '@/lib/label'
import type { DecisionId, ReaderId, Reading, Verdict } from '@/lib/types'

const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
const MESSAGE = `I need a 5–10 page website by Friday. Please create the full landing page experience.
Actually no rush, next month is fine. There are 4 pages.`

const five = <T,>(v: T): T[] => [v, v, v, v, v]
const none = five(null)
const r = (decision: DecisionId, answers: (string | number)[], quotes: (string | null)[]): Reading[] =>
  answers.map((a, i) => ({ reader: READERS[i], decision, answer: String(a), quote: quotes[i] }))
const CLEAR = 'I need a website by Friday, with 4 pages.'
const label = (d: DecisionId, answers: (string | number)[], quotes: (string | null)[], verdict: Verdict, message = MESSAGE) =>
  labelDecision(r(d, answers, quotes), message, verdict)

describe('labelDecision', () => {
  test('a page range stays unclear even when all five readers agree (the case that fooled all five)', () => {
    expect(label('pages', five(5), five('5–10 page website'), 'settles').label).toBe('unclear')
  })
  test('a quote that settles the point confirms it, with the client’s own words and place', () => {
    const got = label('deadline', five(3), five('BY friday'), 'settles', CLEAR)
    expect(got).toMatchObject({ label: 'confirmed', quote: 'by Friday' })
    expect(CLEAR.slice(got.span!.start, got.span!.end)).toBe('by Friday')
  })
  test('full agreement with no quote is only an assumption', () => {
    expect(label('payments', five('no'), none, 'failed')).toMatchObject({ label: 'assumed', quote: null, span: null })
  })
  test('different guesses with no quote leave the point open', () => {
    expect(label('deadline', [21, 28, 21, 14, 21], none, 'failed', 'I need a website for my shop.').label).toBe('open')
  })
  test('a real quote about something else does not count', () => {
    expect(label('text_by', five('builder'), five('create the full landing page experience'), 'unrelated'))
      .toMatchObject({ label: 'assumed', quote: null })
  })
  test('a quote the client never wrote does not count', () => {
    expect(label('payments', five('yes'), five('we take card payments'), 'settles').label).toBe('assumed')
  })
  test('a failed check never confirms', () => {
    const got = label('deadline', five(3), five('by Friday'), 'failed')
    expect(got.label).toBe('unclear')
    expect(got.rule).toBe('The check failed, so we treat this as unclear')
  })
  test('two readers with a quote are not enough', () => {
    const got = label('pages', five(4), ['4 pages', '4 pages', null, null, null], 'settles', CLEAR)
    expect(got.label).toBe('unclear')
    expect(got.rule).toBe('Only two of five readers could quote the client')
  })
  test('two conflicting statements are unclear', () => {
    expect(label('deadline', [3, 30, 3, 30, 3],
      ['by Friday', 'next month is fine', 'by Friday', 'next month is fine', 'by Friday'], 'settles').label).toBe('unclear')
  })
  test('a quote that only half answers is unclear', () => {
    expect(label('deadline', five(30), five('next month is fine'), 'partly').label).toBe('unclear')
  })
  test('no readings at all leave the point open', () => {
    expect(labelDecision([], MESSAGE, 'settles').label).toBe('open')
  })
})

describe('isRange', () => {
  test.each(['5-10 pages', '5–10 page', '5 to 10 pages', 'about 5', 'up to 5', 'at least 5', '5+ pages', 'five to ten pages', '3 or 4 pages'])(
    'pages: %s', q => expect(isRange('pages', q)).toBe(true))
  test.each(['5 pages', 'five pages', 'Home, Menu and Contact'])('pages: not %s', q => expect(isRange('pages', q)).toBe(false))
  test('a deadline is a range only before a unit of time', () => {
    expect(isRange('deadline', 'in 2-3 weeks')).toBe(true)
    expect(isRange('deadline', 'about 10 days')).toBe(true)
    expect(isRange('deadline', 'by 12-01-2027')).toBe(false)
    expect(isRange('deadline', 'within 3 weeks')).toBe(false)
  })
  test('other decisions have no ranges', () => expect(isRange('payments', '5-10')).toBe(false))
})

test('pickQuote takes the fullest found quote from the largest group', () => {
  const readings = r('deadline', [3, 3, 3, 30, 3], ['website by Friday', 'by Friday', 'made up words', 'next month is fine', null])
  expect(pickQuote(readings, MESSAGE)).toEqual({ answer: '3', quote: 'website by Friday' })
  expect(pickQuote(r('deadline', five(3), none), MESSAGE)).toBeNull()
})
