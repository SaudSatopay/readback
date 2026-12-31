/** Cases 5 to 16 from the independent review on 31 December. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { briefToText } from '@/lib/export'
import { afterReply, newSession, view } from '@/lib/session'
import { DECISIONS } from '@/lib/decisions'
import { mask } from '@/lib/mask'
import type { Label, Point, ReaderId, Reading, Review } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', async () => ({ checkQuotes, checkReply: (await import('./judge')).viaQuotes(checkQuotes) }))
const { readAll } = await import('@/lib/ai/readers')
const { readReply } = await import('@/lib/reply')
const { runReview } = await import('@/lib/review')

const p = (id: string, label: Label, more: Partial<Point> = {}): Point => ({
  id, kind: id.startsWith('stated') ? 'stated' : 'decision', title: DECISIONS.find(d => d.id === id)?.title ?? id, label, category: null, quote: null, span: null, answers: [],
  question: label === 'confirmed' ? null : `Ask ${id}?`, trace: null, ...more,
})
const review = (...points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })
const settles = async (items: { id: string }[]) => Object.fromEntries(items.map(i => [i.id, 'settles']))
const nothing = { ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [] }
const says = (some: object) => callClaude.mockResolvedValue({ ...nothing, ...some })

beforeEach(() => { callClaude.mockReset(); checkQuotes.mockReset().mockImplementation(settles) })
afterEach(() => { vi.useRealTimers() })

test('5. a bare "yes" is written out in the brief', () => {
  const b = buildBrief(review(p('pages', 'confirmed', { quote: 'yes', value: '5', from: 'reply', category: 'deliverable' }), p('photos_by', 'confirmed', { quote: '2. ok', value: 'client', from: 'reply' })))
  expect(b.fields.map(f => f.value)).toEqual(['5 pages (client said “yes”)', 'Client (client said “2. ok”)'])
  expect(b.checklist[0].text).toBe('Pages: 5 pages')
})

describe('6. an answer is read against the reply that was really sent', () => {
  const sent = 'Hi, two questions:\n\n1. Would you like 8 pages?\n2. Do you need payments?'
  test('"yes" is checked against the question in the sent text', async () => {
    says({ pages: { answer: 8, quote: 'yes', asked: 'Would you like 8 pages?' } })
    expect((await readReply({ reply: '1. yes', sent, extra: [] }))[0]).toMatchObject({ label: 'confirmed', value: '8' })
    expect(checkQuotes.mock.calls[0][0][0]).toMatchObject({ asked: 'Would you like 8 pages?', reading: 'Pages: 8 pages', words: 'yes' })
  })
  test('the checker is told what a yes or no is about, so it cannot read it the wrong way round', async () => {
    const asks = 'Hi, one quick question:\n\n1. We would plan no online payments. Is that right?'
    says({ payments: { answer: 'yes', quote: 'we do want online payments', asked: 'We would plan no online payments. Is that right?' } })
    await readReply({ reply: 'And we do want online payments.', sent: asks, extra: [] })
    expect(checkQuotes.mock.calls[0][0][0]).toMatchObject({ reading: 'Payments: yes', question: expect.stringContaining('people pay on the site') })
  })
  test('"yes" to a question we never sent settles nothing', async () => {
    says({ pages: { answer: 5, quote: 'yes', asked: 'We would plan 5 pages. Is that right?' } })
    expect((await readReply({ reply: '1. yes', sent, extra: [] }))[0]).toMatchObject({ label: 'unclear' })
  })
  test('our own quoted question is not the client’s answer', async () => {
    says({ pages: { answer: 5, quote: 'We would plan 5 pages', asked: null } })
    expect(await readReply({ reply: '> 2. We would plan 5 pages. Is that right?\nLet me think about it', sent, extra: [] })).toEqual([])
  })
})

test('words that settle one point are not quoted back to ask about another', async () => {
  const quote = 'Launch by 15 March 2027', plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[0], quote: ['deadline', 'finished_when'].includes(d.id) ? quote : null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [] } : plan))
  checkQuotes.mockImplementation(async (items: { id: string }[]) => Object.fromEntries(items.map(i => [i.id, i.id === 'deadline' ? 'settles' : 'partly'])))
  const { points } = await runReview(`We need a website. ${quote}.`, () => {})
  expect(points.find(x => x.id === 'deadline')).toMatchObject({ label: 'confirmed', quote })
  expect(points.find(x => x.id === 'finished_when')).toMatchObject({ label: 'unclear', quote, question: 'What has to be true for you to call this finished?' })
})

describe('7 and 10. stated extras', () => {
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[0], quote: null }]))
  const run = async (message: string, item: object) => {
    callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [item] } : plan))
    return (await runReview(message, () => {})).points.filter(x => x.kind === 'stated')
  }
  test('a cropped quote does not hide "not"', async () => {
    const [blog] = await run('We need a website. We do not want a blog on it.', { category: 'feature', text: 'Blog', quote: 'a blog' })
    expect(blog.label).toBe('unclear')
  })
  test.each([['Core pages are Home, Menu, About and Contact', 'confirmed'], ['a page about our history', 'confirmed'], ['a budget of about ₹40,000', 'unclear'], ['around 40 products', 'unclear'], ['roughly the same menu', 'unclear']])('"about" is doubt only before a number: %s', async (quote, label) => {
    expect((await run(`We need a website. ${quote}.`, { category: 'deliverable', text: 'Detail', quote }))[0].label).toBe(label)
  })
  test('the check sees the whole sentence', async () => {
    await run('We need a website with a blog for news.', { category: 'feature', text: 'Blog', quote: 'a blog' })
    expect(checkQuotes.mock.calls[0][0][0].sentence).toBe('We need a website with a blog for news.')
  })
  test.each(['SEO blog', '24/7 AI blog', 'blogger pages'])('the title "%s" is not accepted for "a blog"', async text => {
    expect((await run('We need a website with a blog.', { category: 'feature', text, quote: 'a blog' }))[0].title).toBe('a blog')
  })
})

test('11 and 12. a reply can settle an extra detail, and returns where its words sit', async () => {
  const reply = 'Bookings by phone only. We love https://bluetokai.com/home for the style.'
  const safe = mask(reply)
  says({ look: { quote: safe.slice(24, 58) }, extra: [{ id: 'stated-1', quote: 'Bookings by phone only' }, { id: 'stated-9', quote: 'by phone' }] })
  const got = await readReply({ reply, sent: 'x', extra: [{ id: 'stated-1', title: 'Booking', question: 'You wrote “some booking thing”. What exactly do you need here?' }] })
  expect(got.map(x => x.id)).toEqual(['look', 'stated-1'])
  expect(got[0].quote).toContain('•')
  expect(reply.slice(got[0].span!.start, got[0].span!.end)).toBe('We love https://bluetokai.com/home')
  expect(got[1]).toMatchObject({ label: 'confirmed', title: 'Booking', quote: 'Bookings by phone only', span: { start: 0, end: 22 } })
})

describe('14. the client’s later answer wins', () => {
  test('over what the user typed', () => {
    const s = newSession('m', review(p('pages', 'open'), p('payments', 'open')))
    s.edits = { pages: '5 pages', payments: 'Later' }
    const next = { ...s, ...afterReply(s, [p('pages', 'confirmed', { quote: '8 pages', value: '8', from: 'reply' })]) }
    expect(view(next).rows.find(r => r.id === 'pages')).toMatchObject({ value: '8 pages', state: 'confirmed' })
    expect(next.edits).toEqual({ payments: 'Later' })
  })
  test('and the checklist follows, keeping ticks and the user’s own lines', () => {
    const s = newSession('m', review(p('enquiry_form', 'confirmed', { category: 'feature', quote: 'a contact form', answers: [{ reader: 'shop', answer: 'yes' }] }), p('pages', 'open', { category: 'deliverable' }), p('stated-1', 'confirmed', { title: 'Blog', category: 'feature', quote: 'a blog' })))
    s.tasks = { done: { 'stated-1': true }, text: { 'stated-1': 'Blog for news' }, removed: [], added: [{ id: 'mine-1', text: 'Map', done: false }] }
    const next = { ...s, ...afterReply(s, [p('enquiry_form', 'confirmed', { quote: 'no form please', value: 'no', from: 'reply', category: 'constraint' }), p('pages', 'confirmed', { quote: '6 pages', value: '6', category: 'deliverable', from: 'reply' })]) }
    expect(view(next).checklist).toEqual([
      { id: 'pages', text: 'Pages: “6 pages”', done: false }, { id: 'stated-1', text: 'Blog for news', done: true }, { id: 'mine-1', text: 'Map', done: false },
    ])
    expect(briefToText(view(next))).toContain('[x] Blog for news')
  })
})

test('15. one slow reader does not hold up the other four', async () => {
  vi.useFakeTimers()
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[0], quote: null }]))
  let calls = 0
  callClaude.mockImplementation(() => (++calls === 1 ? new Promise(() => {}) : Promise.resolve(plan)))
  const got: Reading[][] = []
  void readAll('m', () => {}).then(r => got.push(r))
  await vi.advanceTimersByTimeAsync(19_000)
  expect(got).toHaveLength(0)
  await vi.advanceTimersByTimeAsync(1_500)
  expect(new Set(got[0].map((r: Reading): ReaderId => r.reader)).size).toBe(4)
})

test('16. questions the user chose are never dropped for less important ones', () => {
  const s = newSession('m', review(...DECISIONS.map(d => p(d.id, 'open'))))
  s.pinned = ['deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions']
  expect(view(s).full).toBe(true)
  s.pinned = [...s.pinned, 'self_edit']
  expect(view(s).questions.map(q => q.id)).toEqual(['deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions'])
  s.pinned = ['deadline']
  expect(view(s).full).toBe(false)
})

test('clearing a confirmed field gives it a number again, like any other gap', () => {
  const s = newSession('m', review(p('pages', 'confirmed', { quote: '6 pages' })))
  s.edits = { pages: ' ' }
  expect(view(s).rows[0]).toMatchObject({ state: 'missing', number: 1 })
})
