/** An anonymous ranking found this: a booking was filed under "Contact form", and then the booking itself was gone. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { DECISIONS, decision } from '@/lib/decisions'
import { withReplyWords } from '@/lib/request'
import { afterReply, newSession, view } from '@/lib/session'
import type { Does, Point, Review, Verdict } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn(), checkReply = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes, checkReply }))
const { runReview } = await import('@/lib/review')
const { readAnswer } = await import('@/lib/reply')
beforeEach(() => { callClaude.mockReset(); checkQuotes.mockReset(); checkReply.mockReset() })

type Item = [text: string, quote: string, category?: string]
const first = async (message: string, items: Item[], said: Record<string, [string | number, string]> = {}, verdicts: Record<string, Verdict> = {}): Promise<Review> => {
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: said[d.id]?.[0] ?? (d.answers === 'number' ? 5 : d.answers[0]), quote: said[d.id]?.[1] ?? null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: items.map(([text, quote, category = 'feature']) => ({ category, text, quote })), wishes: [], asked: [] } : plan))
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, verdicts[i.id] ?? 'settles'])))
  return runReview(message, () => {})
}
const line = (r: Review, title: RegExp) => view(newSession('m', r)).rows.find(x => title.test(x.title))
const BOOK = 'People need to be able to book a class on the site'

describe('a request survives when a decision is unsure about the same words', () => {
  test('the booking is confirmed and on the checklist, and the contact form is asked openly', async () => {
    const r = await first(`Pottery studio site please. ${BOOK}. No blog.`, [['Class booking', BOOK]], { enquiry_form: ['yes', BOOK] }, { enquiry_form: 'partly' })
    expect(line(r, /book/i)).toMatchObject({ state: 'confirmed', value: BOOK })
    expect(buildBrief(r).checklist.map(t => t.text).join()).toMatch(/book a class/)
    expect(line(r, /Contact form/)).toMatchObject({ state: 'missing', question: decision('enquiry_form')!.ask.open })
    expect(buildBrief(r).reply).not.toContain(BOOK)
  })
  test('the same for any other decision: vouchers beside an unsure payment', async () => {
    const quote = 'People should be able to buy gift vouchers and pay for them somehow'
    const r = await first(`Studio site. ${quote}.`, [['Gift vouchers', quote]], { payments: ['yes', quote] }, { payments: 'partly' })
    expect(line(r, /voucher/i)?.state).toBe('confirmed')
    expect(line(r, /Payments/)?.state).toBe('unclear')
  })
  test.each<[string, string, Item[], string, string]>([
    ['the same subject is still said once', 'We take the photos with my sister soon', [['Sister takes photos', 'We take the photos with my sister soon', 'responsibility']], 'photos_by', 'client'],
    ['an easy panel is the same as editing later', 'It should be easy to update', [['Easy updates', 'It should be easy to update']], 'self_edit', 'yes'],
  ])('%s', async (_, quote, items, id, answer) => {
    const r = await first(`Bakery site. ${quote}.`, items, { [id]: [answer, quote] }, { [id]: 'partly' })
    expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test('a vague word still keeps its request unclear', async () => {
    const r = await first('We want a modern gallery on the site.', [['Modern gallery', 'a modern gallery']])
    expect(r.points.filter(p => p.kind === 'stated' && p.label === 'confirmed').map(p => p.quote)).not.toContain('a modern gallery')
  })
})

describe('contact form words', () => {
  test.each(['We need a contact form', 'an enquiry form for parents', 'Customers should be able to get in touch', 'a form that asks for name and phone', 'Visitors can request a quote', 'people can send us a message', 'Patients submit appointment requests'])('about it: %s', q => expect(decision('enquiry_form')!.about!.test(q)).toBe(true))
  test.each([BOOK, 'online appointment booking', 'users can create an account', 'sell our mugs and bowls'])('not about it: %s', q => expect(decision('enquiry_form')!.about!.test(q)).toBe(false))
})

test('a new wish in the client’s answer gets its own line, also when the words were filed under payments', async () => {
  const quote = 'I’d also like people to be able to buy gift vouchers for classes on the site'
  const PAY = decision('payments')!.ask.open, before = await first('Pottery studio site please, 4 pages.', [], { pages: [4, '4 pages'] })
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, d.id === 'payments' ? { answer: 'yes', quote, asked: PAY } : { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [], more: [{ category: 'feature', text: 'Gift vouchers', quote }] })
  const does: Record<string, Does> = { payments: 'partly' }
  checkReply.mockImplementation(async ({ items }: { items: { id: string }[] }) => ({ results: Object.fromEntries(items.map(i => [i.id, { does: does[i.id] ?? 'answers', now: null }])), missed: [], asked: [], failed: false }))
  const s = newSession('m', before), { points } = await readAnswer({ reply: `${quote}.`, sent: `Hi, 1. ${PAY}`, extra: [], settled: [{ id: 'pages', words: '4 pages' }] })
  const after = { ...s, ...afterReply(s, withReplyWords(points as Point[], `${quote}.`)) }
  expect(view(after).rows.find(x => /voucher/i.test(x.title))).toMatchObject({ state: 'confirmed', value: quote })
  expect(view(after).checklist.map(t => t.text).join()).toMatch(/gift vouchers/)
})
