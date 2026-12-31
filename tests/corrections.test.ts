/** The audit, part C and D: a client may change their mind. A clear change is taken, a vague one is not, and nothing is lost. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { briefToText } from '@/lib/export'
import { DECISIONS, decision } from '@/lib/decisions'
import { mergeReply, putBack } from '@/lib/merge'
import { afterReply, newSession, view, type Session } from '@/lib/session'
import type { Point, ReaderId, Review } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes }))
const { readReply } = await import('@/lib/reply')

const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
const settled = (id: string, quote: string, answer: string, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: decision(id)?.title ?? id, label: 'confirmed', category: decision(id)?.category ?? null, quote, span: null,
  answers: READERS.map(reader => ({ reader, answer })), question: null, trace: { quoted: 5, total: 5, verdict: 'settles', rule: 'x' }, ...more,
})
const open = (id: string): Point => ({ ...settled(id, '', '5'), label: 'open', quote: null, question: decision(id)!.ask.open })
const detail = (id: string, title: string, quote: string): Point => ({ ...settled(id, quote, ''), kind: 'stated', title, answers: [] })
const review = (...points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })

/** What the reply reader would return. The check always agrees, so only our own rules can hold something back. */
interface Said { [id: string]: { answer: string | number; quote: string } }
const hear = async (reply: string, said: Said = {}, more: object[] = [], extra: { id: string; quote: string }[] = [], details: { id: string; title: string; question: string; words?: string }[] = []) => {
  callClaude.mockResolvedValue({
    ...Object.fromEntries(DECISIONS.map(d => [d.id, said[d.id] ? { ...said[d.id], asked: null } : { answer: null, quote: null, asked: null }])), look: { quote: null }, extra, more,
  })
  return readReply({ reply, sent: 'Hi, a question?', extra: details })
}
const round = async (s: Session, ...args: Parameters<typeof hear>): Promise<Session> => ({ ...s, ...afterReply(s, await hear(...args)) })
const row = (s: Session, id: string) => view(s).rows.find(r => r.id === id)!
beforeEach(() => { checkQuotes.mockReset().mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles']))) })

describe('one sentence at a time, after the client settled 4 pages', () => {
  const start = () => newSession('m', review(settled('pages', '4 pages', '4')))
  test.each([
    ['Make it 6 pages instead of 4.', '6 pages', 6], ['Actually, we want 6 pages.', 'we want 6 pages', 6], ['make it 6 pages', 'make it 6 pages', 6],
    ['Four no longer works. We need 6 pages.', 'We need 6 pages', 6], ['Correction: 6 pages.', '6 pages', 6],
  ])('a clear change is taken: %s', async (reply, quote, answer) => {
    const s = await round(start(), reply, { pages: { answer, quote } })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true })
    expect(row(s, 'pages').was.map(w => w.words)).toEqual(['4 pages'])
    expect(view(s).questions).toEqual([])
  })
  test.each([
    ['Maybe we could do 6 pages.', 'we could do 6 pages'], ['6 pages if the budget allows.', '6 pages'], ['We might increase it to 6 pages if the budget permits.', 'increase it to 6 pages'],
    ['Originally four, but the marketing team wants six pages.', 'the marketing team wants six pages'], ['Could you make it 6 pages?', 'make it 6 pages'], ['Maybe six pages if funding comes through', 'six pages'],
  ])('a maybe changes nothing, but the user sees it: %s', async (reply, quote) => {
    const s = await round(start(), reply, { pages: { answer: 6, quote } })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: false, value: '4 pages' })
    expect(row(s, 'pages').maybe).toContain(quote)
  })
  test('a different answer with no sign of a change is a real contradiction', async () => {
    const s = await round(start(), 'We need 6 pages.', { pages: { answer: 6, quote: 'We need 6 pages' } })
    expect(row(s, 'pages')).toMatchObject({ state: 'unclear', question: 'First you wrote “4 pages”, then “We need 6 pages”. Which one is right?' })
  })
  test('saying it again changes nothing', async () => {
    const before = start(), s = await round(before, 'Yes, still 4 pages.', { pages: { answer: 4, quote: 'still 4 pages' } })
    expect(s.review.points[0]).toBe(before.review.points[0])
  })
  test('"Ignore the six-page idea. Stay with four." goes back, with both changes kept', async () => {
    const six = await round(start(), 'Make it 6 pages.', { pages: { answer: 6, quote: 'Make it 6 pages' } })
    const four = await round(six, 'Ignore the six-page idea. Stay with four pages.', { pages: { answer: 4, quote: 'Stay with four pages' } })
    expect(row(four, 'pages')).toMatchObject({ state: 'confirmed', updated: true })
    expect(row(four, 'pages').was.map(w => w.words)).toEqual(['4 pages', 'Make it 6 pages'])
  })
  test('a contradiction is cleared by the next answer', async () => {
    const torn = await round(start(), 'We need 6 pages.', { pages: { answer: 6, quote: 'We need 6 pages' } })
    const s = await round(torn, 'Six is right.', { pages: { answer: 6, quote: 'Six is right' } })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed' })
  })
})

test('a withdrawn feature leaves the checklist, and stays in the history', async () => {
  const before = newSession('m', review(settled('enquiry_form', 'with a contact form', 'yes')))
  expect(view(before).checklist).toHaveLength(1)
  const s = await round(before, 'We no longer need a contact form.', { enquiry_form: { answer: 'no', quote: 'We no longer need a contact form' } })
  expect(row(s, 'enquiry_form')).toMatchObject({ state: 'confirmed', updated: true })
  expect(view(s).checklist).toEqual([])
  expect(row(s, 'enquiry_form').was[0].words).toBe('with a contact form')
})
test('two dates that are both fine settle nothing', async () => {
  const s = await round(newSession('m', review(open('deadline'))), 'Friday would be great, but Monday is also fine.', { deadline: { answer: 3, quote: 'Friday would be great, but Monday is also fine' } })
  expect(row(s, 'deadline').state).toBe('unclear')
})
test('"Yes, but only after launch" keeps its condition', async () => {
  const s = await round(newSession('m', review(open('self_edit'))), 'Yes, but only after launch.', { self_edit: { answer: 'yes', quote: 'Yes, but only after launch' } })
  expect(row(s, 'self_edit').state).toBe('unclear')
})

describe('D2: the same number can hide a change', () => {
  const three = () => newSession('m', review(settled('pages', 'Exactly 3 pages: Home, Menu and Contact', '3')))
  test('other page names', async () => {
    const s = await round(three(), 'Replace Menu with About. Still 3 pages.', { pages: { answer: 3, quote: 'Replace Menu with About. Still 3 pages' } })
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '3 pages: Home, About and Contact' })
    expect(row(s, 'pages').was[0].words).toBe('Exactly 3 pages: Home, Menu and Contact')
  })
  test('the same names in another order are a repeat', async () => {
    const before = three(), s = await round(before, 'Yes: 3 pages: Contact, Home and Menu.', { pages: { answer: 3, quote: '3 pages: Contact, Home and Menu' } })
    expect(s.review.points[0]).toBe(before.review.points[0])
  })
  test('a page added, and one removed', async () => {
    const four = await round(three(), 'Correction: make it 4 pages, adding About.', { pages: { answer: 4, quote: 'make it 4 pages, adding About' } })
    expect(row(four, 'pages').value).toBe('4 pages: Home, Menu, Contact and About')
    const less = await round(four, 'Actually, remove Menu.', { pages: { answer: 3, quote: 'remove Menu' } })
    expect(row(less, 'pages')).toMatchObject({ state: 'confirmed', value: '3 pages: Home, Contact and About' })
  })
  test('a new number that does not fit the new list is asked about', async () => {
    const s = await round(three(), 'Make it 5 pages, adding About.', { pages: { answer: 5, quote: 'Make it 5 pages, adding About' } })
    expect(row(s, 'pages')).toMatchObject({ state: 'unclear', question: 'You wrote “Make it 5 pages, adding About”. That gives 4 pages: Home, Menu, Contact and About. Which others do you need?' })
  })
  test('the same budget with a new limit', async () => {
    const quote = '₹40,000 is only for development. Hosting and maintenance are extra'
    const s = await round(newSession('m', review(detail('stated-1', 'Budget', 'Budget ₹40,000'))), `${quote}.`, {}, [], [{ id: 'stated-1', quote }], [{ id: 'stated-1', title: 'Budget', question: '', words: 'Budget ₹40,000' }])
    expect(row(s, 'stated-1')).toMatchObject({ state: 'confirmed', updated: true, value: quote })
    expect(row(s, 'stated-1').was[0].words).toBe('Budget ₹40,000')
  })
  test('a different budget with no sign of a change is a contradiction', async () => {
    const quote = 'Budget is ₹50,000'
    const s = await round(newSession('m', review(detail('stated-1', 'Budget', 'Budget ₹40,000'))), `${quote}.`, {}, [], [{ id: 'stated-1', quote }], [{ id: 'stated-1', title: 'Budget', question: '', words: 'Budget ₹40,000' }])
    expect(row(s, 'stated-1')).toMatchObject({ state: 'unclear' })
  })
})

test('a removed page is noticed even when the AI reader overlooks it', async () => {
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [], more: [] })
  const words = 'four pages: Home, About, Services and Contact', settledPoint = settled('pages', words, '4')
  const hears = (reply: string) => readReply({ reply, sent: 'Hi', extra: [], settled: [{ id: 'pages', words }] })
  const s0 = newSession('m', review(settledPoint)), s = { ...s0, ...afterReply(s0, await hears('Thanks. Actually, remove Services.')) }
  expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '3 pages: Home, About and Contact' })
  expect(await hears('Please remove the slider.')).toEqual([])
  expect(await hears('Thanks, all good.')).toEqual([])
})
test('a sentence about payments does not rewrite the rule about orders', async () => {
  const quote = 'We need online deposits for phone orders'
  const s = await round(newSession('m', review(open('payments'), detail('stated-0', 'No online orders', 'No online orders'))), `${quote}.`, { payments: { answer: 'yes', quote } }, [], [{ id: 'stated-0', quote }], [{ id: 'stated-0', title: 'No online orders', question: '', words: 'No online orders' }])
  expect(row(s, 'stated-0')).toMatchObject({ state: 'confirmed', updated: false, value: 'No online orders' })
})
test('words about paying go to payments, even when the AI reader files them under orders', async () => {
  const quote = 'We need online deposits for phone orders', orders = [{ id: 'stated-0', title: 'No online orders', question: '', words: 'No online orders' }]
  const s = await round(newSession('m', review(open('payments'), detail('stated-0', 'No online orders', 'No online orders'))), `${quote}.`, {}, [], [{ id: 'stated-0', quote }], orders)
  expect(row(s, 'stated-0')).toMatchObject({ updated: false, value: 'No online orders' })
  expect(row(s, 'payments').point!.quote).toBe(quote)
  // A budget may talk about deposits. That is still the budget.
  const half = 'Budget ₹40,000 with a 50% deposit'
  const b = await round(newSession('m', review(open('payments'), detail('stated-1', 'Budget', 'Budget ₹40,000'))), `${half}.`, {}, [], [{ id: 'stated-1', quote: half }], [{ id: 'stated-1', title: 'Budget', question: '', words: 'Budget ₹40,000' }])
  expect(row(b, 'stated-1').value).toBe(half)
  expect(row(b, 'payments').state).toBe('missing')
})
test('a detail that is only added to keeps its first words', async () => {
  const quote = 'You also renew it every year'
  const s = await round(newSession('m', review(detail('stated-0', 'Hosting', 'You handle hosting'))), `${quote}.`, {}, [], [{ id: 'stated-0', quote }], [{ id: 'stated-0', title: 'Hosting', question: '', words: 'You handle hosting' }])
  expect(row(s, 'stated-0')).toMatchObject({ updated: true, value: 'You handle hosting; You also renew it every year' })
})
test('M1: something new in the answer is added, not dropped', async () => {
  const quote = 'We also need a blog'
  const s = await round(newSession('m', review(settled('pages', '4 pages', '4'))), `${quote}.`, {}, [{ category: 'deliverable', text: 'Blog', quote }])
  expect(view(s).rows.find(r => r.title === 'Blog')).toMatchObject({ state: 'confirmed', value: quote })
  expect(view(s).checklist.map(t => t.text)).toContain(`Blog: “${quote}”`)
  const again = await round(s, 'And a gallery.', {}, [{ category: 'deliverable', text: 'Gallery', quote: 'And a gallery' }])
  expect(view(again).rows.filter(r => ['Blog', 'Gallery'].includes(r.title))).toHaveLength(2)
})

test('a change is checked together with what it changes', async () => {
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, d.id === 'enquiry_form' ? { answer: 'no', quote: 'forget the form', asked: null } : { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [], more: [] })
  await readReply({ reply: 'Actually, forget the form.', sent: 'Hi', extra: [], settled: [{ id: 'enquiry_form', words: 'We need a contact form' }] })
  expect(checkQuotes.mock.calls[0][0][0].question).toBe('So far the client wanted “We need a contact form”. Do these words say that the client wants no contact form?')
})
test('a maybe about the pages is noted on the pages, not as a new line', async () => {
  const quote = 'We might increase it to 7 pages if the budget permits', s0 = newSession('m', review(settled('pages', '5 pages', '5')))
  callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [], more: [{ category: 'constraint', text: 'More pages', quote }] })
  const s = { ...s0, ...afterReply(s0, await readReply({ reply: `${quote}.`, sent: 'Hi', extra: [], settled: [{ id: 'pages', words: '5 pages' }] })) }
  expect(view(s).rows).toHaveLength(1)
  expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', value: '5 pages', maybe: `${quote}.` })
})

describe('undo', () => {
  test('one click brings the old answer back, and the change stays on record', async () => {
    const s = await round(newSession('m', review(settled('pages', '4 pages', '4'))), 'Make it 6 pages.', { pages: { answer: 6, quote: 'Make it 6 pages' } })
    const back = { ...s, review: putBack(s.review, 'pages', s.round) }
    expect(row(back, 'pages')).toMatchObject({ state: 'confirmed', value: '4 pages' })
    expect(row(back, 'pages').was.map(w => w.words)).toEqual(['Make it 6 pages'])
  })
  test('nothing to undo changes nothing', () => {
    const r = review(settled('pages', '4 pages', '4'))
    expect(putBack(r, 'pages', 1)).toEqual(r)
  })
})

test('M8: what the user typed is only replaced when the client answers that very point', async () => {
  let s = newSession('m', review(open('pages'), open('revisions')))
  s = await round(s, '5 pages', { pages: { answer: 5, quote: '5 pages' } })
  s = { ...s, edits: { pages: '5 pages and a blog' } }
  s = await round(s, 'two rounds', { revisions: { answer: 2, quote: 'two rounds' } })
  expect(s.edits).toEqual({ pages: '5 pages and a blog' })
  s = await round(s, 'Actually make it 6 pages', { pages: { answer: 6, quote: 'make it 6 pages' } })
  expect(s.edits).toEqual({})
})

describe('the audit’s bakery, both rounds', () => {
  const first = newSession('m', review(
    settled('deadline', 'Launch by 15 March 2027', '74'), settled('pages', 'Exactly 3 pages: Home, Menu and Contact', '3'), open('payments'),
    settled('text_by', 'We will supply all text and photos', 'client'), settled('photos_by', 'We will supply all text and photos', 'client'), settled('revisions', 'Include two rounds of revisions', '2'),
    { ...open('finished_when'), label: 'unclear', quote: 'Launch by 15 March 2027' }, open('enquiry_form'), open('self_edit'), open('logo'),
    detail('stated-0', 'Online orders', 'No online orders'), detail('stated-1', 'Budget', 'Budget ₹40,000'), detail('stated-2', 'Hosting', 'You handle hosting'),
  ))
  const ANSWER = 'Yes to the contact form. No, we do not want to edit it ourselves. Finished means the site is live and a test enquiry reaches our inbox. Correction: make it 4 pages, adding About. Replace the old deadline with 30 April 2027. We need online deposits for phone orders.'
  const second = async () => {
    checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, i.id === 'payments' ? 'partly' : 'settles'])))
    return round(first, ANSWER, {
      enquiry_form: { answer: 'yes', quote: 'Yes to the contact form' }, self_edit: { answer: 'no', quote: 'No, we do not want to edit it ourselves' },
      finished_when: { answer: 'site_live', quote: 'Finished means the site is live and a test enquiry reaches our inbox' }, pages: { answer: 4, quote: 'make it 4 pages, adding About' },
      deadline: { answer: 120, quote: 'Replace the old deadline with 30 April 2027.' }, payments: { answer: 'yes', quote: 'We need online deposits for phone orders.' },
    })
  }
  test('the brief holds the new facts and keeps the old ones on record', async () => {
    const s = await second()
    expect(row(s, 'pages')).toMatchObject({ state: 'confirmed', updated: true, value: '4 pages: Home, Menu, Contact and About' })
    expect(row(s, 'deadline')).toMatchObject({ state: 'confirmed', updated: true, value: '30 April 2027' })
    expect(row(s, 'deadline').was[0].words).toBe('Launch by 15 March 2027')
    for (const id of ['enquiry_form', 'self_edit', 'finished_when', 'text_by', 'photos_by', 'revisions', 'stated-0', 'stated-1', 'stated-2']) expect(row(s, id).state).toBe('confirmed')
    expect(row(s, 'stated-0').value).toBe('No online orders')
  })
  test('the next reply only asks what is still open', async () => {
    const v = view(await second())
    expect(v.questions.map(q => q.text)).toEqual(['You wrote “We need online deposits for phone orders”. Should people pay on the site itself, or through a separate payment link?', 'Do you already have a logo?'])
    expect(v.reply).toMatch(/^Hi, thanks for the answers\. Noted the changes to the deadline and pages\. A few more questions:/)
    expect(v.reply).not.toMatch(/Which one is right|\.”\.|“[^”]*\.”/)
  })
  test('the exported text matches the screen', async () => {
    const text = briefToText(view(await second()))
    expect(text).toContain('Deadline: 30 April 2027')
    expect(text).toContain('Pages: 4 pages: Home, Menu, Contact and About')
    expect(text).not.toMatch(/15 March|3 pages/)
  })
})

test('merging never touches points the client did not mention', () => {
  const r = review(settled('pages', '4 pages', '4'), settled('deadline', 'by Friday', '2'))
  expect(mergeReply(r, []).points).toEqual(r.points)
})
