/**
 * The audit, part C and D: a client may change their mind. A clear change is taken, a vague one is not, and nothing is lost.
 * Here the AI's judgement is made up, so these tests cover our own rules. eval/replies.ts asks the real AI.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { checkReply as CheckReply, Heard, Judged, Missed } from '@/lib/ai/check'
import { briefToText } from '@/lib/export'
import { DECISIONS, decision } from '@/lib/decisions'
import { mergeReply, putBack } from '@/lib/merge'
import { withReplyWords } from '@/lib/request'
import { afterReply, newSession, view, type Session } from '@/lib/session'
import type { Does, Point, ReaderId, Review } from '@/lib/types'

const callClaude = vi.fn(), checkReply = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkReply }))
const { readAnswer } = await import('@/lib/reply')

const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
const settled = (id: string, quote: string, answer: string, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: decision(id)?.title ?? id, label: 'confirmed', category: decision(id)?.category ?? null, quote, span: null,
  answers: READERS.map(reader => ({ reader, answer })), question: null, trace: { quoted: 5, total: 5, verdict: 'settles', rule: 'x' }, ...more,
})
const open = (id: string): Point => ({ ...settled(id, '', '5'), label: 'open', quote: null, question: decision(id)!.ask.open })
const detail = (id: string, title: string, quote: string): Point => ({ ...settled(id, quote, ''), kind: 'stated', title, answers: [] })
const review = (...points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })
const start = (...points: Point[]) => newSession('m', review(...points))

/** What the made-up reader finds, by point: the answer and the words. `extra` and `more` are the reader's other lists. */
interface Read { [id: string]: { answer: string | number; quote: string; asked?: string } | unknown; look?: string; extra?: { id: string; quote: string }[]; more?: object[] }
type Judge = Record<string, Does | [Does, string]>
const judged = (judge: Judge, items: Heard[]): Record<string, Judged> => Object.fromEntries(items.map(i => {
  const j = judge[i.id] ?? 'answers'
  return [i.id, Array.isArray(j) ? { does: j[0], now: j[1] } : { does: j, now: null }]
}))
const say = (read: Read, judge: Judge, missed: Missed[] = [], later: Judge = {}) => {
  const { look = null, extra = [], more = [], ...said } = read
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null, ...(said[d.id] as object) }])), look: { quote: look }, extra, more })
  checkReply.mockReset()
    .mockImplementationOnce(async (x: Parameters<typeof CheckReply>[0]) => ({ results: judged(judge, x.items), missed, failed: false }))
    .mockImplementationOnce(async (x: Parameters<typeof CheckReply>[0]) => ({ results: judged(later, x.items), missed: [], failed: false }))
}
/** Sends an answer the way the site does. */
const round = async (s: Session, reply: string, read: Read = {}, judge: Judge = {}, missed: Missed[] = [], later: Judge = {}) => {
  say(read, judge, missed, later)
  const rows = view(s).rows
  const { points, unused } = await readAnswer({
    reply, sent: 'Hi, a question?', settled: rows.filter(r => r.point?.kind === 'decision' && r.state === 'confirmed').map(r => ({ id: r.id, words: r.value })),
    extra: rows.filter(r => r.point?.kind === 'stated').map(r => ({ id: r.id, title: r.title, question: r.question ?? '', ...(r.state === 'confirmed' && { words: r.value }) })),
  })
  return { ...s, ...afterReply(s, withReplyWords(points, reply)), unused: unused.map(u => reply.slice(u.start, u.end)) }
}
const row = (s: Session, id: string) => view(s).rows.find(r => r.id === id)!
beforeEach(() => { callClaude.mockReset(); checkReply.mockReset() })

describe('what a sentence does to a settled point', () => {
  const four = () => start(settled('pages', '4 pages', '4')), six = { pages: { answer: 6, quote: '6 pages' } }
  test('replaces: the new answer is taken, the old one is kept', async () => {
    const s = await round(four(), 'Make it 6 pages instead of 4.', six, { pages: ['replaces', '6 pages'] })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '6 pages' })
    expect(row(s, 'pages').was.map(w => w.words)).toEqual(['4 pages'])
    expect(view(s).questions).toEqual([])
  })
  test('wish: nothing changes, and the user sees the whole sentence', async () => {
    const s = await round(four(), 'Once the budget is approved, make it 6 pages.', six, { pages: 'wish' })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: false, value: '4 pages', maybe: 'Once the budget is approved, make it 6 pages.' })
  })
  test.each(['Maybe we could do 6 pages.', 'Actually, we might need 6 pages.', 'Could you make it 6 pages?'])('a brake: "%s" is a wish, even if the AI calls it a change', async reply => {
    const s = await round(four(), reply, six, { pages: ['replaces', '6 pages'] })
    expect(row(s, 'pages')).toMatchObject({ value: '4 pages', updated: false, maybe: reply })
  })
  test('differs: a different answer with no sign of a change is asked about', async () => {
    const s = await round(four(), 'We need 6 pages.', six, { pages: 'differs' })
    expect(row(s, 'pages')).toMatchObject({ state: 'unclear', question: 'First you wrote “4 pages”, then “6 pages”. Which one is right?' })
  })
  test('same: nothing changes, and an older maybe is cleared', async () => {
    const before = four(), s = await round(before, 'Yes, still 4 pages.', { pages: { answer: 4, quote: 'still 4 pages' } }, { pages: 'same' })
    expect(s.review.points[0]).toBe(before.review.points[0])
    const maybe = await round(before, 'Maybe 6 pages.', six, { pages: 'wish' }), done = await round(maybe, 'We decided: 4 pages, no more.', { pages: { answer: 4, quote: '4 pages' } }, { pages: 'same' })
    expect([row(maybe, 'pages').maybe, row(done, 'pages').maybe]).toEqual(['Maybe 6 pages.', null])
  })
  test('partly: the point opens again, with the old answer on record', async () => {
    const s = await round(start(settled('deadline', 'Launch by 15 March 2027', '74')), 'Please extend the deadline by two weeks.', { deadline: { answer: 88, quote: 'extend the deadline by two weeks' } }, { deadline: 'partly' })
    expect(row(s, 'deadline')).toMatchObject({ state: 'unclear', question: 'You wrote “extend the deadline by two weeks”. What is the new date?' })
    expect(row(s, 'deadline').was[0].words).toBe('Launch by 15 March 2027')
  })
  test('unrelated: nothing changes, and the sentence is listed', async () => {
    const s = await round(four(), 'The menu page should load fast.', { pages: { answer: 4, quote: 'The menu page should load fast' } }, { pages: 'unrelated' })
    expect(row(s, 'pages')).toMatchObject({ value: '4 pages', updated: false })
    expect(s.unused).toEqual(['The menu page should load fast.'])
  })
  test('when the AI treats a settled point as new, code compares the two answers', async () => {
    expect(row(await round(four(), '4 pages.', { pages: { answer: 4, quote: '4 pages' } }), 'pages').state).toBe('confirmed')
    expect(row(await round(four(), 'We need 6 pages.', six), 'pages').state).toBe('unclear')
  })
  test('back and forth keeps every step', async () => {
    const a = await round(four(), 'Make it 6 pages.', six, { pages: ['replaces', '6 pages'] })
    const b = await round(a, 'Ignore the six-page idea. Stay with four pages.', { pages: { answer: 4, quote: 'Stay with four pages' } }, { pages: ['replaces', '4 pages'] })
    expect(row(b, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '4 pages' })
    expect(row(b, 'pages').was.map(w => w.words)).toEqual(['4 pages', '6 pages'])
  })
  test('a contradiction is cleared by the next answer, written so that it can be read alone', async () => {
    const torn = await round(four(), 'We need 6 pages.', six, { pages: 'differs' })
    const s = await round(torn, 'Six is right.', { pages: { answer: 6, quote: 'Six is right' } }, { pages: ['answers', '6 pages'] })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', value: '6 pages' })
  })
})

describe('the new wording must be the client’s', () => {
  const march = () => start(settled('deadline', 'Launch by 15 March 2027', '74'))
  test('the new date is taken, not the old one beside it', async () => {
    const quote = 'Change the deadline from 15 March 2027 to 30 April 2027'
    const s = await round(march(), `${quote}.`, { deadline: { answer: 120, quote } }, { deadline: ['replaces', '30 April 2027'] })
    expect(row(s, 'deadline')).toMatchObject({ value: '30 April 2027', updated: true })
  })
  test('a date the AI worked out is refused, and the client’s sentence is shown', async () => {
    const quote = 'extend the deadline by two weeks', s = await round(march(), `Please ${quote}.`, { deadline: { answer: 88, quote } }, { deadline: ['replaces', '29 March 2027'] })
    expect(row(s, 'deadline').value).toBe(quote)
  })
  test('a new range is still a range', async () => {
    const s = await round(start(settled('pages', '4 pages', '4')), 'Actually, make it 5 to 8 pages.', { pages: { answer: 6, quote: 'make it 5 to 8 pages' } }, { pages: ['replaces', '5 to 8 pages'] })
    expect(row(s, 'pages')).toMatchObject({ state: 'unclear' })
  })
  test('"from 4 to 6 pages" is a change, not a range', async () => {
    const s = await round(start(settled('pages', '4 pages', '4')), 'Please increase it from 4 to 6 pages.', { pages: { answer: 6, quote: 'increase it from 4 to 6 pages' } }, { pages: ['replaces', '6 pages'] })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', value: '6 pages' })
  })
})

describe('D2: the same number can hide a change', () => {
  const three = () => start(settled('pages', 'Exactly 3 pages: Home, Menu and Contact', '3'))
  test.each([
    ['Replace Menu with About. Still 3 pages.', 3, '3 pages: Home, About and Contact'], ['Please change the Menu page to Catering.', 3, '3 pages: Home, Catering and Contact'],
    ['Replace the Menu page with a Gallery page for our cakes.', 3, '3 pages: Home, Gallery and Contact'], ['Correction: make it 4 pages, adding About.', 4, '4 pages: Home, Menu, Contact and About'], ['Actually, remove Menu.', 2, '2 pages: Home and Contact'],
  ])('%s', async (reply, answer, now) => {
    const s = await round(three(), reply, { pages: { answer, quote: reply.replace(/\.$/, '') } }, { pages: ['replaces', now] })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: now })
    expect(row(s, 'pages').was[0].words).toBe('Exactly 3 pages: Home, Menu and Contact')
  })
  test('a new number that does not fit the new list is asked about', async () => {
    const s = await round(three(), 'Make it 5 pages, adding About.', { pages: { answer: 5, quote: 'Make it 5 pages, adding About' } }, { pages: ['replaces', '5 pages: Home, Menu, Contact and About'] })
    expect(row(s, 'pages')).toMatchObject({ state: 'unclear', question: 'You wrote “Make it 5 pages, adding About”. That gives 4 pages: Home, Menu, Contact and About. Which others do you need?' })
  })
  test.each([
    ['5 pages', 'We also need a page for our trainers.', 6, 'adds', '6 pages, one for our trainers', '5 pages; We also need a page for our trainers'],
    ['2 pages: Home and Menu', 'Please remove Menu.', 1, 'replaces', '1 page: Home', '1 page: Home'],
  ] as const)('the number of pages never disappears: %s, then %s', async (words, reply, answer, does, now, value) => {
    const s = await round(start(settled('pages', words, '5')), reply, { pages: { answer, quote: reply.replace(/\.$/, '') } }, { pages: [does, now] })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', value })
  })
  test('a page nobody named is not invented', async () => {
    const s = await round(three(), 'Please add one more page.', { pages: { answer: 4, quote: 'add one more page' } }, { pages: ['replaces', '4 pages: Home, Menu, Contact and Extras'] })
    expect(row(s, 'pages').value).toBe('Exactly 3 pages: Home, Menu and Contact; add one more page')
  })
})

describe('an agreed price is never lost', () => {
  const budget = () => start(settled('pages', '4 pages', '4'), detail('stated-1', 'Budget', 'Budget ₹40,000'))
  const extra = (quote: string) => ({ extra: [{ id: 'stated-1', quote }] })
  test('an addition keeps the amount, with the AI’s wording or without it', async () => {
    const quote = 'with hosting included in the budget', reply = `Actually make it 6 pages, ${quote}.`
    expect(row(await round(budget(), reply, extra(quote), { 'stated-1': ['adds', 'Budget ₹40,000, hosting included'] }), 'stated-1').value).toBe('Budget ₹40,000, hosting included')
    expect(row(await round(budget(), reply, extra(quote), { 'stated-1': ['adds', 'hosting included'] }), 'stated-1').value).toBe(`Budget ₹40,000; ${quote}`)
    expect(row(await round(budget(), reply, extra(quote), { 'stated-1': ['replaces', 'hosting included in the budget'] }), 'stated-1').value).toBe(`Budget ₹40,000; ${quote}`)
  })
  test('a second amount is added beside the first', async () => {
    const quote = 'Hosting at ₹3,000 a year is on top of that', s = await round(budget(), `${quote}.`, extra(quote), { 'stated-1': 'adds' })
    expect(row(s, 'stated-1')).toMatchObject({ state: 'confirmed', updated: true, value: `Budget ₹40,000; ${quote}` })
  })
  test('a new amount in the same breath as new pages changes both', async () => {
    const s = await round(budget(), 'Actually, 6 pages for ₹50,000.', { pages: { answer: 6, quote: '6 pages' }, ...extra('6 pages for ₹50,000') }, { pages: ['replaces', '6 pages'], 'stated-1': ['replaces', 'Budget ₹50,000'] })
    expect([row(s, 'pages').value, row(s, 'stated-1').value]).toEqual(['6 pages', 'Budget ₹50,000'])
    expect(row(s, 'stated-1').was[0].words).toBe('Budget ₹40,000')
  })
  test('two sentences about one budget are read together', async () => {
    const s = await round(budget(), 'Raise the budget to ₹50,000. Hosting is on top of that.', { extra: [{ id: 'stated-1', quote: 'Raise the budget to ₹50,000' }, { id: 'stated-1', quote: 'Hosting is on top of that' }] }, { 'stated-1': ['replaces', 'Budget ₹50,000, hosting on top of that'] })
    expect(checkReply.mock.calls[0][0].items).toMatchObject([{ id: 'stated-1', words: 'Raise the budget to ₹50,000. Hosting is on top of that' }])
    expect(row(s, 'stated-1').value).toBe('Budget ₹50,000, hosting on top of that')
  })
  test('another number is not a price', async () => {
    const quote = 'Instead of one payment we will pay in 2 parts', s = await round(budget(), `${quote}.`, extra(quote), { 'stated-1': ['replaces', 'pay in 2 parts'] })
    expect(row(s, 'stated-1').value).toBe(`Budget ₹40,000; ${quote}`)
  })
  test('more pages alone leave the price as it was', async () => {
    const s = await round(budget(), 'Make it 6 pages.', { pages: { answer: 6, quote: 'Make it 6 pages' } }, { pages: ['replaces', '6 pages'] })
    expect(row(s, 'stated-1')).toMatchObject({ value: 'Budget ₹40,000', updated: false })
  })
})

describe('nothing the client says is dropped without a word', () => {
  test('a new detail becomes a line of its own, in this round and the next', async () => {
    const quote = 'We also need a blog', s = await round(start(settled('pages', '4 pages', '4')), `${quote}.`, { more: [{ category: 'deliverable', text: 'Blog', quote }] })
    expect(view(s).rows.find(r => r.title === 'Blog')).toMatchObject({ state: 'confirmed', value: quote })
    expect(view(s).checklist.map(t => t.text)).toContain(`Blog: “${quote}”`)
    const again = await round(s, 'And a gallery.', { more: [{ category: 'deliverable', text: 'Gallery', quote: 'And a gallery' }] })
    expect(view(again).rows.filter(r => ['Blog', 'Gallery'].includes(r.title))).toHaveLength(2)
  })
  test('a new detail that is only a wish is asked about', async () => {
    const quote = 'Maybe a blog', s = await round(start(settled('pages', '4 pages', '4')), `${quote}.`, { more: [{ category: 'deliverable', text: 'Blog', quote }] }, { 'new-0': 'wish' })
    expect(view(s).rows.find(r => r.title === 'Blog')).toMatchObject({ state: 'unclear', question: 'You wrote “Maybe a blog”. Should this be included?' })
  })
  test('words filed under the wrong point become a detail', async () => {
    const quote = 'No online orders', s = await round(start(open('payments')), `${quote}.`, { payments: { answer: 'no', quote }, more: [{ category: 'constraint', text: 'Online orders', quote }] })
    expect(row(s, 'payments').state).toBe('missing')
    expect(view(s).rows.find(r => r.value === quote)).toMatchObject({ state: 'confirmed' })
  })
  test('one sentence is not shown twice: not beside a maybe, and not when a line already holds its words', async () => {
    const wish = 'Once the budget is approved, make it 6 pages.', four = start(settled('pages', '4 pages', '4'))
    const a = await round(four, wish, { pages: { answer: 6, quote: 'make it 6 pages' }, more: [{ category: 'constraint', text: 'Budget approval', quote: 'Once the budget is approved' }] }, { pages: 'wish', 'new-0': 'wish' })
    expect(view(a).rows).toHaveLength(1)
    const more = [{ category: 'constraint', text: 'Products', quote: 'all 40 products uploaded' }]
    const b = await round(start(settled('finished_when', 'Finished when the site is live', 'site_live')), 'Finished means live and all 40 products uploaded.', { finished_when: { answer: 'site_live', quote: 'Finished means live' }, more }, { finished_when: ['adds', 'Finished when the site is live and all 40 products uploaded'] })
    expect(view(b).rows.map(r => r.value)).toEqual(['Finished when the site is live and all 40 products uploaded'])
    const c = await round(four, 'Please keep the 4 pages.', { more: [{ category: 'constraint', text: 'Pages', quote: 'keep the 4 pages' }] }, { 'new-0': 'same' })
    expect([view(c).rows.length, c.unused]).toEqual([1, []])
  })
  test('words the reader overlooked get a check of their own', async () => {
    const quote = 'Actually, remove Services', s = await round(start(settled('pages', 'four pages: Home, About, Services and Contact', '4')), `Thanks. ${quote}.`, {}, {},
      [{ id: 'pages', title: 'Pages', category: 'deliverable', answer: null, quote }], { pages: ['replaces', '3 pages: Home, About and Contact'] })
    expect(checkReply).toHaveBeenCalledTimes(2)
    expect(row(s, 'pages')).toMatchObject({ value: '3 pages: Home, About and Contact', updated: true })
  })
  test('overlooked words may also be something new, and never a second copy', async () => {
    const quote = 'The site must also work in Hindi', s = await round(start(open('logo')), `${quote}.`, {}, {}, [{ id: 'new', title: 'Hindi', category: 'constraint', answer: null, quote }])
    expect(view(s).rows.find(r => r.title === 'Hindi')).toMatchObject({ state: 'confirmed', value: quote })
    const once = await round(start(open('logo')), `${quote}.`, { more: [{ category: 'feature', text: 'Hindi', quote }] }, {}, [{ id: 'new', title: 'Language', category: 'constraint', answer: null, quote }])
    expect(view(once).rows.filter(r => r.value === quote)).toHaveLength(1)
  })
  test('words first taken as something new move to the point they belong to', async () => {
    const quote = 'We need online deposits for phone orders', s = await round(start(open('payments')), `${quote}.`, { more: [{ category: 'feature', text: 'Online deposits', quote }] }, {}, [{ id: 'payments', title: 'Payments', category: 'feature', answer: 'yes', quote: `${quote}.` }], { payments: 'partly' })
    expect(view(s).rows).toHaveLength(1)
    expect(row(s, 'payments')).toMatchObject({ state: 'unclear', quote })
  })
  test.each([
    ['a firm request beside a maybe', '4 pages', 'Maybe 6 pages later, but add a WhatsApp button now.', { answer: 6, quote: '6 pages' }, 'wish'],
    ['a request in the same breath as a new page', 'Exactly 3 pages: Home, Menu and Contact', 'Add About and a WhatsApp button now.', { answer: 4, quote: 'Add About and a WhatsApp button now' }, ['replaces', '4 pages: Home, Menu, Contact and About']],
    ['more than the client had said before', '4 pages', '4 pages is right, and a WhatsApp button now.', { answer: 4, quote: '4 pages is right, and a WhatsApp button now' }, 'same'],
  ] as const)('%s gets its own line', async (_name, words, reply, pages, does) => {
    const s = await round(start(settled('pages', words, '4')), reply, { pages, more: [{ category: 'feature', text: 'WhatsApp button', quote: 'a WhatsApp button now' }] }, { pages: does as Does })
    expect(view(s).rows.find(r => r.title === 'WhatsApp button')).toMatchObject({ state: 'confirmed', value: 'a WhatsApp button now' })
  })
  test('unused words are listed piece by piece, short ones too, but not small talk', async () => {
    const five = { pages: { answer: 5, quote: '5 pages' } }
    expect((await round(start(open('pages')), '5 pages, also Hindi version and our old blog posts must be moved over.', five)).unused).toEqual(['also Hindi version and our old blog posts must be moved over.'])
    expect((await round(start(open('pages')), 'Hi! 5 pages. No ads. Thanks a lot, talk soon!', five)).unused).toEqual(['No ads.'])
    expect((await round(start(open('pages')), '1. 5 pages\n2. yes\n3) No ads', five)).unused).toEqual(['3) No ads'])
  })
  test('a to-do found by the second check reaches the checklist, and a dropped one leaves it', async () => {
    const a = await round(start(open('pages')), 'We want a blog too.', {}, {}, [{ id: 'new', title: 'Blog', category: 'deliverable', answer: null, quote: 'We want a blog too' }])
    expect(view(a).checklist).toHaveLength(1)
    const id = view(a).rows.find(r => r.title === 'Blog')!.id
    const b = await round(a, 'Forget the blog.', { extra: [{ id, quote: 'Forget the blog' }] }, { [id]: ['replaces', 'Forget the blog'] })
    expect(view(b).checklist).toEqual([])
    expect(row(b, id)).toMatchObject({ state: 'confirmed', updated: true })
  })
  test('without that second check, the user still sees the sentence', async () => {
    say({}, {}, [{ id: 'new', title: 'Hindi', category: 'constraint', answer: null, quote: 'The site must also work in Hindi' }])
    checkReply.mockReset().mockResolvedValueOnce({ results: {}, missed: [{ id: 'new', title: 'Hindi', category: 'constraint', answer: null, quote: 'The site must also work in Hindi' }], failed: false }).mockResolvedValueOnce({ results: {}, missed: [], failed: true })
    const got = await readAnswer({ reply: 'Thanks a lot! The site must also work in Hindi.', sent: 'x', extra: [] })
    expect(got).toEqual({ points: [], unused: [{ start: 14, end: 47 }] })
  })
  test('more about a settled answer is added to it', async () => {
    const quote = 'The contact form should also ask for the event date', s = await round(start(settled('enquiry_form', 'with a contact form', 'yes')), `${quote}.`, { enquiry_form: { answer: 'yes', quote } }, { enquiry_form: 'adds' })
    expect(row(s, 'enquiry_form')).toMatchObject({ state: 'confirmed', updated: true, value: `with a contact form; ${quote}` })
  })
  test('a rule about orders stays as it was when the client talks about deposits', async () => {
    const quote = 'We need online deposits for phone orders', s = await round(start(open('payments'), detail('stated-0', 'No online orders', 'No online orders')), `${quote}.`,
      { payments: { answer: 'yes', quote }, extra: [{ id: 'stated-0', quote }] }, { payments: 'partly', 'stated-0': 'unrelated' })
    expect(row(s, 'stated-0')).toMatchObject({ state: 'confirmed', updated: false, value: 'No online orders' })
    expect(row(s, 'payments').question).toBe(`You wrote “${quote}”. Should people pay on the site itself, or through a separate payment link?`)
  })
})

test('a withdrawn feature leaves the checklist, and stays in the history', async () => {
  const before = start(settled('enquiry_form', 'with a contact form', 'yes'))
  expect(view(before).checklist).toHaveLength(1)
  const quote = 'We no longer need a contact form', s = await round(before, `${quote}.`, { enquiry_form: { answer: 'no', quote } }, { enquiry_form: ['replaces', 'no contact form'] })
  expect(row(s, 'enquiry_form')).toMatchObject({ state: 'confirmed', updated: true })
  expect(view(s).checklist).toEqual([])
  expect(row(s, 'enquiry_form').was[0].words).toBe('with a contact form')
})
test('a changed look keeps its history too', async () => {
  const modern: Point = { ...detail('vague-0', 'modern', 'modern'), kind: 'vague', label: 'unclear' }
  const a = await round(start(modern), 'We like the Apple site.', { look: 'the Apple site' })
  expect(row(a, 'look')).toMatchObject({ state: 'confirmed', value: 'the Apple site' })
  const b = await round(a, 'Actually, we prefer the Airbnb look.', { look: 'the Airbnb look' }, { look: ['replaces', 'the Airbnb look'] })
  expect(row(b, 'look')).toMatchObject({ value: 'the Airbnb look', updated: true })
  expect(row(b, 'look').was.map(w => w.words)).toEqual(['the Apple site'])
})

describe('undo', () => {
  test('one click brings the old answer back, and the change stays on record', async () => {
    const s = await round(start(settled('pages', '4 pages', '4')), 'Make it 6 pages.', { pages: { answer: 6, quote: 'Make it 6 pages' } }, { pages: ['replaces', '6 pages'] })
    const back = { ...s, review: putBack(s.review, 'pages', s.round) }
    expect(row(back, 'pages')).toMatchObject({ state: 'confirmed', value: '4 pages' })
    expect(row(back, 'pages').was.map(w => w.words)).toEqual(['6 pages'])
  })
  test('nothing to undo changes nothing', () => {
    const r = review(settled('pages', '4 pages', '4'))
    expect(putBack(r, 'pages', 1)).toEqual(r)
  })
})

test('M8: what the user typed or ticked goes only when the client changes that very point', async () => {
  let s: Session = start(open('pages'), open('revisions'), settled('enquiry_form', 'with a contact form', 'yes'))
  s = await round(s, '5 pages', { pages: { answer: 5, quote: '5 pages' } })
  s = { ...s, edits: { pages: '5 pages and a blog' }, tasks: { ...s.tasks, done: { pages: true, enquiry_form: true } } }
  s = await round(s, 'two rounds', { revisions: { answer: 2, quote: 'two rounds' } })
  expect([s.edits, s.tasks.done]).toEqual([{ pages: '5 pages and a blog' }, { pages: true, enquiry_form: true }])
  s = await round(s, 'Actually make it 6 pages', { pages: { answer: 6, quote: 'make it 6 pages' } }, { pages: ['replaces', '6 pages'] })
  expect([s.edits, s.tasks.done]).toEqual([{}, { enquiry_form: true }])
})

describe('the audit’s bakery, both rounds', () => {
  const first = start(
    settled('deadline', 'Launch by 15 March 2027', '74'), settled('pages', 'Exactly 3 pages: Home, Menu and Contact', '3'), open('payments'),
    settled('text_by', 'We will supply all text and photos', 'client'), settled('photos_by', 'We will supply all text and photos', 'client'), settled('revisions', 'Include two rounds of revisions', '2'),
    { ...open('finished_when'), label: 'unclear', quote: 'Launch by 15 March 2027' }, open('enquiry_form'), open('self_edit'), open('logo'),
    detail('stated-0', 'Online orders', 'No online orders'), detail('stated-1', 'Budget', 'Budget ₹40,000'), detail('stated-2', 'Hosting', 'You handle hosting'),
  )
  const ANSWER = 'Yes to the contact form. No, we do not want to edit it ourselves. Finished means the site is live and a test enquiry reaches our inbox. Correction: make it 4 pages, adding About. Replace the old deadline with 30 April 2027. We need online deposits for phone orders.'
  const second = () => round(first, ANSWER, {
    enquiry_form: { answer: 'yes', quote: 'Yes to the contact form' }, self_edit: { answer: 'no', quote: 'No, we do not want to edit it ourselves' },
    finished_when: { answer: 'site_live', quote: 'Finished means the site is live and a test enquiry reaches our inbox' }, pages: { answer: 4, quote: 'make it 4 pages, adding About' },
    deadline: { answer: 120, quote: 'Replace the old deadline with 30 April 2027.' }, payments: { answer: 'yes', quote: 'We need online deposits for phone orders.' },
  }, { payments: 'partly', pages: ['replaces', '4 pages: Home, Menu, Contact and About'], deadline: ['replaces', '30 April 2027'] })
  test('the brief holds the new facts and keeps the old ones on record', async () => {
    const s = await second()
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '4 pages: Home, Menu, Contact and About' })
    expect(row(s, 'deadline')).toMatchObject({ state: 'confirmed', updated: true, value: '30 April 2027' })
    expect(row(s, 'deadline').was[0].words).toBe('Launch by 15 March 2027')
    for (const id of ['enquiry_form', 'self_edit', 'finished_when', 'text_by', 'photos_by', 'revisions', 'stated-0', 'stated-1', 'stated-2']) expect(row(s, id).state).toBe('confirmed')
    expect(row(s, 'stated-0').value).toBe('No online orders')
    expect(s.unused).toEqual([])
  })
  test('the next reply only asks what is still open', async () => {
    const v = view(await second())
    expect(v.questions.map(q => q.text)).toEqual(['You wrote “We need online deposits for phone orders”. Should people pay on the site itself, or through a separate payment link?', 'Do you already have a logo?'])
    expect(v.reply).toMatch(/^Hi, thanks for the answers\. Noted the changes: deadline and pages\. A few more questions:/)
    expect(v.reply).not.toMatch(/Which one is right|\.”\.|“[^”]*\.”/)
  })
  test('the exported text matches the screen', async () => {
    const text = briefToText(view(await second()))
    expect(text).toContain('Deadline: 30 April 2027')
    expect(text).toContain('Pages: 4 pages: Home, Menu, Contact and About')
    expect(text).not.toMatch(/15 March|3 pages/)
  })
})

test('contact details come back in full, in the brief and in a note', async () => {
  const phone = '98765 43210', before = start(detail('stated-0', 'Phone', `Show our phone ${phone} at the top`))
  const quote = 'Also put it in the footer', s = await round(before, `${quote}.`, { extra: [{ id: 'stated-0', quote }] }, { 'stated-0': 'adds' })
  expect(row(s, 'stated-0').value).toBe(`Show our phone ${phone} at the top; ${quote}`)
  const reply = `Maybe use ${phone} instead.`, m = await round(before, reply, { extra: [{ id: 'stated-0', quote: 'Maybe use [phone••••] instead' }] }, { 'stated-0': 'wish' })
  expect(row(m, 'stated-0').maybe).toBe(reply)
})
test('a maybe never reopens a settled point, whatever the AI calls it', async () => {
  const s = await round(start(settled('pages', '4 pages', '4')), 'Maybe around 6 pages.', { pages: { answer: 6, quote: 'around 6 pages' } }, { pages: 'partly' })
  expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', value: '4 pages', maybe: 'Maybe around 6 pages.' })
})

test('merging never touches points the client did not mention', () => {
  const r = review(settled('pages', '4 pages', '4'), settled('deadline', 'by Friday', '2'))
  expect(mergeReply(r, []).points).toEqual(r.points)
})
test('if the check fails, nothing changes', async () => {
  say({ pages: { answer: 6, quote: '6 pages' } }, {})
  checkReply.mockReset().mockResolvedValue({ results: {}, missed: [], failed: true })
  await expect(readAnswer({ reply: '6 pages', sent: 'x', extra: [] })).rejects.toThrow('check failed')
})

/** A blind reviewer wrote "Skip the Hindi version for now", and it landed on the checklist as work to do. */
describe('something the client drops is no work to do', () => {
  const maybe = (): Session => start({ ...detail('wish-0', 'Hindi version', 'Maybe a Hindi version too'), label: 'unclear', category: 'feature', question: 'You wrote “Maybe a Hindi version too”. Should this be included?' })
  test('a wish that is dropped stays in the brief as a limit', async () => {
    const quote = 'Skip the Hindi version for now', s = await round(maybe(), `${quote}.`, { extra: [{ id: 'wish-0', quote }] })
    expect(row(s, 'wish-0')).toMatchObject({ state: 'confirmed', value: quote })
    expect(view(s).checklist).toEqual([])
  })
  test('a wish that is taken up is work to do', async () => {
    const quote = 'Please include the Hindi version', s = await round(maybe(), `${quote}.`, { extra: [{ id: 'wish-0', quote }] })
    expect(view(s).checklist).toHaveLength(1)
  })
  test('so does something new that is ruled out', async () => {
    const quote = 'Forget the gallery', s = await round(start(open('logo')), `${quote}.`, { more: [{ category: 'feature', text: 'Gallery', quote }] })
    expect(view(s).checklist).toEqual([])
  })
})
