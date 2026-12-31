/** Problems found on 31 December by five AI visitors who used the live site alone, and by the tuning set. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DECISIONS, decision } from '@/lib/decisions'
import { replyText, STYLES } from '@/lib/export'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes }))
const { runReview } = await import('@/lib/review')

type Answer = { answer: string | number; quote: string | null }
const review = async (message: string, some: Record<string, Answer> = {}, items: object[] = []) => {
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items }
    : { ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[1], quote: null }])), ...some }))
  return runReview(message, () => {})
}
beforeEach(() => { checkQuotes.mockReset().mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles']))) })

test('a client who asks whether a date is possible has not settled it', async () => {
  const r = await review('We want our own online store. Can you do it in 2 weeks?', { deadline: { answer: 14, quote: 'Can you do it in 2 weeks?' } })
  expect(r.points.find(p => p.id === 'deadline')).toMatchObject({ label: 'unclear' })
  const s = await review('We want our own online store. It must be live in 2 weeks.', { deadline: { answer: 14, quote: 'It must be live in 2 weeks' } })
  expect(s.points.find(p => p.id === 'deadline')).toMatchObject({ label: 'confirmed' })
})

test('never asks for a date the client already gave', () => {
  const ask = decision('deadline')!.ask.unclear
  for (const q of ['by 26 January', 'in 2 weeks', 'before February', 'by next Friday']) expect(ask(q)).toBe(`You wrote “${q}”. Is that fixed, or can it move?`)
  for (const q of ['ASAP', 'quickly', 'soon', 'in a few weeks']) expect(ask(q)).toBe(`You wrote “${q}”. What date do you need this by?`)
})

test('a question never promises work or speaks for a studio', () => {
  const all = DECISIONS.flatMap(d => [...(d.answers === 'number' ? ['1', '5'] : d.answers).map(d.ask.assumed), d.ask.unclear('x'), d.ask.open])
  for (const q of all) expect(q).not.toMatch(/\bwe\b|\bour\b/i)
  for (const style of STYLES) for (const n of [0, 1, 3]) for (const round of [1, 2])
    expect(replyText(all.slice(0, n).map((text, i) => ({ id: String(i), text })), style, round)).not.toMatch(/\bwe\b|\bour\b/i)
})

describe('the second check gets a question that the words can answer', () => {
  const asked = () => Object.fromEntries((checkQuotes.mock.calls[0][0] as { id: string; question: string; answer: string }[]).map(i => [i.id, i.question]))
  test('a list of pages is about naming pages, not about a total', async () => {
    await review('The site will have four main pages: Home, About Us, Services, and Contact.', { pages: { answer: 4, quote: 'The site will have four main pages: Home, About Us, Services, and Contact' } })
    expect(asked().pages).toMatch(/name the pages/)
  })
  test('the reader’s answer decides what the words must say', () => {
    expect(decision('payments')!.check('yes')).not.toBe(decision('payments')!.check('no'))
    expect(decision('text_by')!.check('client')).not.toBe(decision('text_by')!.check('builder'))
    expect(decision('payments')!.check('yes')).toMatch(/Selling online is not enough/)
  })
})

test('the same list of pages, counted differently, is still the client’s list', async () => {
  const quote = 'Homepage, articles, category pages and guide templates', message = `We need: ${quote}. Thanks.`
  let n = 3
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [] }
    : { ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[1], quote: null }])), pages: { answer: n++, quote } }))
  const r = await runReview(message, () => {})
  expect(r.points.find(p => p.id === 'pages')).toMatchObject({ label: 'confirmed', quote })
})

test('"I want a new portfolio website" is the job itself, not a detail to ask about', async () => {
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'partly'])))
  const item = (quote: string) => ({ category: 'deliverable', text: quote, quote })
  const r = await review('I want a new portfolio website. Also some booking thing.', {}, [item('I want a new portfolio website'), item('some booking thing')])
  expect(r.points.filter(p => p.kind === 'stated').map(p => p.quote)).toEqual(['some booking thing'])
  expect(r.points.find(p => p.kind === 'stated')!.question).toBe('You wrote “some booking thing”. Could you say more about this?')
})

test('a date in the client’s answer is checked as a date, not as a number of days', async () => {
  const { readReply } = await import('@/lib/reply')
  const sent = 'Hi, one question:\n\n1. What date do you need this by?'
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null }])), look: null, extra: [], deadline: { answer: 46, quote: 'We need it by 15 February.', asked: 'What date do you need this by?' } })
  await readReply({ reply: 'We need it by 15 February.', sent, extra: [] })
  const item = checkQuotes.mock.calls[0][0][0] as { question: string; answer: string }
  expect(item.question).toMatch(/fix one date/)
  expect(item.question).toContain('“What date do you need this by?”')
  expect(`${item.question} ${item.answer}`).not.toMatch(/calendar days|46/)
})
