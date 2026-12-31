import { expect, test } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { rulesOnly } from '@/lib/rules-only'

const at = (message: string, id: string) => rulesOnly(message).points.find(p => p.id === id)!
const confirmed = (message: string) => rulesOnly(message).points.filter(p => p.label === 'confirmed').map(p => [p.id, p.quote])

test('says it is backup mode and used no readers', () => {
  expect(rulesOnly('I need a website for my shop')).toMatchObject({ mode: 'rules', readers: 0, scope: 'website' })
  expect(rulesOnly('x').points.filter(p => p.kind === 'decision')).toHaveLength(10)
})
test.each([
  ['I need a 6 page site', '6 page'], ['We want five pages', 'five pages'], ['a one-page site', 'one-page'],
])('confirms an exact page count: %s', (m, quote) => expect(confirmed(m)).toEqual([['pages', quote]]))
test.each([
  ['Done by Friday please', 'by Friday'], ['live by 20 January', 'by 20 January'], ['The site goes live by January 20th, 2027', 'by January 20th, 2027'],
  ['Ready within 3 weeks', 'within 3 weeks'], ['Launch by 15/02/2027', 'by 15/02/2027'],
])('confirms a named date: %s', (m, quote) => expect(confirmed(m)).toEqual([['deadline', quote]]))
test.each(['a 5-10 page site', 'about 5 pages', 'a landing page', 'by my partner', 'within budget', 'made by hand'])(
  'confirms nothing for: %s', m => expect(confirmed(m)).toEqual([]))
test('a page range is unclear, with its quote', () => {
  expect(at('a 5–10 page site', 'pages')).toMatchObject({ label: 'unclear', quote: '5–10 page' })
})
test('two different dates, or "no rush", are unclear', () => {
  expect(at('by Friday. Or by 20 January', 'deadline').label).toBe('unclear')
  expect(at('by Friday, but no rush', 'deadline').label).toBe('unclear')
})
test('the brief’s own example: nothing is confirmed, and both vague words are asked about', () => {
  const review = rulesOnly('Build a modern website quickly')
  expect(review.points.filter(p => p.label === 'confirmed')).toEqual([])
  expect(at('Build a modern website quickly', 'deadline')).toMatchObject({ label: 'unclear', quote: 'quickly' })
  const text = buildBrief(review).questions.map(q => q.text).join('\n')
  expect(text).toContain('“quickly”')
  expect(text).toContain('“modern”')
})
test('"ASAP" beside a real date is flagged but not asked about', () => {
  const review = rulesOnly('ASAP, by Friday at the latest')
  expect(review.points.find(p => p.kind === 'vague')).toMatchObject({ quote: 'ASAP', label: 'unclear', question: null })
  expect(buildBrief(review).questions.some(q => q.text.includes('ASAP'))).toBe(false)
})
