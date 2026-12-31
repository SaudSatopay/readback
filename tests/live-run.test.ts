/** Problems found when we tested the live site with real AI on 31 December. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DECISIONS } from '@/lib/decisions'
import { locateQuote } from '@/lib/match'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', async () => ({ checkQuotes, checkReply: (await import('./judge')).viaQuotes(checkQuotes) }))
const { runReview } = await import('@/lib/review')

type Answer = { answer: string | number; quote: string | null }
const review = async (message: string, some: Record<string, Answer> = {}, items: object[] = []) => {
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items }
    : { ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[1], quote: null }])), ...some }))
  return runReview(message, () => {})
}
beforeEach(() => { checkQuotes.mockReset().mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles']))) })

describe('locateQuote: a reader who tidied the grammar still found the client’s words', () => {
  const m = 'I run a yoga studio and need a website with 4 pages: Home, Classes and Contact. We do not want a blog with ads.'
  const words = (q: string) => { const s = locateQuote(m, q); return s && m.slice(s.start, s.end) }
  test.each([
    ['I need a website with 4 pages', 'need a website with 4 pages'], ['need a website with 4 pages, please', 'need a website with 4 pages'], ['need a website', 'need a website'],
  ])('%s', (q, found) => expect(words(q)).toBe(found))
  test.each([
    'We want a blog with ads', 'I do not need a website with 4 pages', 'maybe need a website with', '6 need a website with', 'I really truly need a website with', 'I need cake',
  ])('still rejects: %s', q => expect(words(q)).toBeNull())
})

test('a clear page count is confirmed even when readers add a word', async () => {
  const m = 'Hi, I run a small yoga studio and need a website with 4 pages: Home, Classes, Prices and Contact.'
  const r = await review(m, { pages: { answer: 4, quote: 'I need a website with 4 pages: Home, Classes, Prices and Contact.' } })
  expect(r.points.find(p => p.id === 'pages')).toMatchObject({ label: 'confirmed', quote: 'need a website with 4 pages: Home, Classes, Prices and Contact' })
})
test.each(['around 40 products', 'maybe a blog', 'roughly 20 photos'])('"%s" is not exact, so it is Unclear', async quote => {
  const r = await review(`We want an online store, ${quote}, for our candles.`, {}, [{ category: 'constraint', text: quote, quote }])
  expect(r.points.find(p => p.kind === 'stated')).toMatchObject({ label: 'unclear' })
})
test('an opinion is never a confirmed detail, even when the check agrees', async () => {
  const r = await review('We need a website with 4 pages for our salon, live by 30 January. Make it classy.', {}, [{ category: 'constraint', text: 'Style', quote: 'Make it classy' }])
  expect(r.points.filter(p => p.quote?.includes('classy')).map(p => p.label)).toEqual(['unclear'])
})
test('a date is listed once, under the deadline', async () => {
  const m = 'Can you make a website for us? Ideally by next Friday but later is ok.'
  const r = await review(m, { deadline: { answer: 8, quote: 'Ideally by next Friday' } }, [{ category: 'date', text: 'Ideally by next Friday', quote: 'Ideally by next Friday but later is ok' }])
  expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
})
