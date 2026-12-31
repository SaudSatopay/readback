/** What happens around the client's answer in the browser: what is sent, late answers, and the message the user reads. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { app, newMessage, openBrief, openSample, sendAnswer, startReview, undoChange } from '@/lib/app'
import { DECISIONS } from '@/lib/decisions'
import { replyText, STYLES } from '@/lib/export'
import type { Sample } from '@/lib/samples'
import { newSession, upgrade, view } from '@/lib/session'
import type { Point, Review } from '@/lib/types'
import { outcome } from '@/lib/words'

const settled = (id: string, quote: string, answer: string, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: DECISIONS.find(d => d.id === id)?.title ?? id, label: 'confirmed', category: null, quote, span: null, answers: [{ reader: 'shop', answer }], question: null, trace: null, ...more,
})
const REVIEW: Review = { mode: 'ai', scope: 'website', readers: 5, points: [settled('pages', '4 pages', '4'), { ...settled('stated-0', 'Budget ₹40,000', ''), kind: 'stated', title: 'Budget', answers: [] }] }
const six: Point = { ...settled('pages', 'Make it 6 pages', '6'), value: '6', from: 'reply', does: 'replaces', said: 'Make it 6 pages.' }
const fetchMock = vi.fn()
beforeEach(() => { vi.stubGlobal('fetch', fetchMock.mockReset()); app.set({ draft: 'We need 4 pages. Budget ₹40,000.', session: null }); openBrief(REVIEW) })
const answers = (points: Point[]) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ points }) })

test('the server hears what is settled, so "add About" makes sense', async () => {
  answers([])
  await sendAnswer('Actually make it 6 pages. My number is 98765 43210.')
  const body = JSON.parse(fetchMock.mock.calls[0][1].body)
  expect(body.settled).toEqual([{ id: 'pages', words: '4 pages' }])
  expect(body.extra).toEqual([{ id: 'stated-0', title: 'Budget', question: '', words: 'Budget ₹40,000' }])
  expect(fetchMock.mock.calls[0][1].body).not.toContain('98765')
})
test('counts what happened, and undo brings the old answer back', async () => {
  answers([six])
  expect(await sendAnswer('Make it 6 pages.')).toEqual({ settled: 0, updated: 1, reopened: 0, added: 0, maybe: 0, unused: [] })
  expect(view(app.get().session!).rows.find(r => r.id === 'pages')).toMatchObject({ value: 'Make it 6 pages', updated: true })
  undoChange('pages')
  expect(view(app.get().session!).rows.find(r => r.id === 'pages')).toMatchObject({ value: '4 pages', updated: false })
})
test('a late answer never overwrites a newer round', async () => {
  let release!: (v: unknown) => void
  fetchMock.mockReturnValueOnce(new Promise(r => { release = r }))
  const late = sendAnswer('Make it 6 pages.')
  app.set({ session: { ...app.get().session!, round: 5 } })
  release({ ok: true, json: async () => ({ points: [six] }) })
  expect(await late).toBeNull()
  expect(view(app.get().session!).rows.find(r => r.id === 'pages')!.value).toBe('4 pages')
})
test('an answer that arrives after the same example was opened again is ignored', async () => {
  const sample = { id: 'typical', message: 'We need 4 pages.', review: REVIEW } as unknown as Sample
  let release!: (v: unknown) => void
  fetchMock.mockReturnValueOnce(new Promise(r => { release = r }))
  openSample(sample)
  const late = sendAnswer('Make it 6 pages.')
  newMessage(); openSample(sample)
  release({ ok: true, json: async () => ({ points: [six] }) })
  expect(await late).toBeNull()
  expect(view(app.get().session!).rows.find(r => r.id === 'pages')!.value).toBe('4 pages')
})
test('reading the first message again never throws the client’s answer away', async () => {
  answers([six])
  await sendAnswer('Make it 6 pages.')
  const after = app.get().session
  await startReview({ retry: true })
  expect(app.get().session).toBe(after)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
test('sentences that changed nothing come back in the client’s own words', async () => {
  const reply = 'Make it 6 pages. My number is 98765 43210, call me.'
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ points: [six], unused: [{ start: 17, end: reply.length }] }) })
  expect((await sendAnswer(reply))!.unused).toEqual(['My number is 98765 43210, call me.'])
})
test('a tab from before the update asks no old question and gets the new decision', () => {
  const s = upgrade(newSession('m', { ...REVIEW, points: [
    { ...settled('pages', '', '5'), label: 'assumed', quote: null, question: 'The site would have 5 pages. Is that right?' },
    { ...settled('photos_by', '', 'client'), title: 'Photos and logo', label: 'open', quote: null, question: 'You will send the photos and logo. Is that right?' },
    { ...settled('deadline', 'soon', '10'), label: 'unclear', question: 'You wrote “soon”. What date do you need this by?' }, settled('revisions', 'two rounds', '2'),
  ] }))
  const v = view(s)
  expect(v.rows).toHaveLength(DECISIONS.length)
  expect(v.reply).not.toMatch(/is that right/i)
  expect(v.reply).toContain('Which pages do you need, and how many in total?')
  expect(v.reply).toContain('You wrote “soon”.')
  expect(v.rows.find(r => r.id === 'revisions')).toMatchObject({ state: 'confirmed', value: 'two rounds' })
})
test('blank lines around a pasted answer never cut its words', async () => {
  const text = 'Raise the budget to ₹50,000'
  fetchMock.mockImplementation(async (_url, { body }) => {
    const { reply } = JSON.parse(body), start = reply.indexOf(text)
    return { ok: true, json: async () => ({ points: [{ ...REVIEW.points[1], quote: text, span: { start, end: start + text.length }, from: 'reply', does: 'replaces' }], unused: [] }) }
  })
  await sendAnswer(`\n \n${text}\n`)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).reply).toBe(text)
  expect(view(app.get().session!).rows.find(r => r.id === 'stated-0')!.value).toBe(text)
})
test('a very long detail never blocks the next answer', async () => {
  const long = 'We want a page about our history '.repeat(20)
  openBrief({ ...REVIEW, points: [...REVIEW.points, { ...REVIEW.points[1], id: 'stated-1', title: long, quote: long }] })
  answers([])
  await sendAnswer('Thanks')
  for (const e of JSON.parse(fetchMock.mock.calls[0][1].body).extra) expect([e.title.length <= 200, e.question.length <= 600, (e.words ?? '').length <= 600]).toEqual([true, true, true])
})
test('a failed answer changes nothing', async () => {
  fetchMock.mockResolvedValue({ ok: false })
  const before = app.get().session
  expect(await sendAnswer('Make it 6 pages.')).toBeNull()
  expect(app.get().session).toBe(before)
})

describe('C4: the message after an answer', () => {
  const none = { settled: 0, updated: 0, reopened: 0, added: 0, maybe: 0, unused: [] }
  test.each([
    [none, 'That answer didn’t settle any more points. Your reply asks what’s left.'],
    [{ ...none, settled: 1 }, '1 point is now settled. Your reply asks what’s left.'],
    [{ ...none, settled: 3, reopened: 3 }, '3 points are now settled. 3 points changed and need another look. Your reply asks what’s left.'],
    [{ ...none, reopened: 1 }, '1 point changed and needs another look. Your reply asks what’s left.'],
    [{ ...none, settled: 3, updated: 2 }, '3 points are now settled. 2 points are updated, so check if your price changes. Your reply asks what’s left.'],
    [{ ...none, updated: 1, added: 1, maybe: 1 }, '1 point is updated, so check if your price changes. 1 new detail is in the brief. 1 answer is only a maybe, so nothing changed there. Your reply asks what’s left.'],
  ])('%o', (o, text) => expect(outcome(o)).toBe(text))
  test('changes are noted in every tone, also when nothing is left to ask', () => {
    for (const style of STYLES) for (const q of [[], [{ id: 'x', text: 'Do you already have a logo?' }]]) {
      const text = replyText(q, style, 2, ['deadline', 'pages'])
      expect(text).toContain('Noted the changes: deadline and pages.')
      expect(text).not.toMatch(/\.\.|\. [a-z]|”\.”/)
    }
  })
})
