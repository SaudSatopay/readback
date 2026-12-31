import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DECISIONS } from '@/lib/decisions'
import { mergeReply } from '@/lib/merge'
import { buildBrief } from '@/lib/brief'
import type { Label, Point, Review } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', async () => ({ checkQuotes, checkReply: (await import('./judge')).viaQuotes(checkQuotes) }))
const { AiError } = await import('@/lib/ai/client')
const { readReply } = await import('@/lib/reply')
const { POST } = await import('@/app/api/reply/route')

const says = (some: Record<string, { answer?: unknown; quote: string | null; asked?: string }>) => callClaude.mockResolvedValue({
  ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null }])), look: { quote: null }, extra: [], ...some,
})
const sent = 'Hi, one quick question:\n\n1. We would plan 5 pages. Is that right?'
const p = (id: string, label: Label, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: DECISIONS.find(d => d.id === id)?.title ?? id, label, category: null, quote: null, span: null, answers: [],
  question: label === 'confirmed' ? null : `Ask ${id}?`, trace: null, ...more,
})
const review = (...points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })

beforeEach(() => {
  callClaude.mockReset()
  checkQuotes.mockReset().mockImplementation(async (items: { id: string }[]) => Object.fromEntries(items.map(i => [i.id, 'settles'])))
})

describe('readReply', () => {
  test('confirms only what the reply settles', async () => {
    says({ pages: { answer: 5, quote: '5 pages' }, photos_by: { answer: 'client', quote: "I'll send the photos" } })
    const got = await readReply({ reply: "5 pages, and I'll send the photos", sent, extra: [] })
    expect(got.map(x => [x.id, x.label, x.quote, x.from])).toEqual([
      ['pages', 'confirmed', '5 pages', 'reply'], ['photos_by', 'confirmed', "I'll send the photos", 'reply'],
    ])
  })
  test('"yes" is checked against the question we asked', async () => {
    says({ pages: { answer: 5, quote: 'yes', asked: 'We would plan 5 pages. Is that right?' } })
    expect((await readReply({ reply: '1. yes', sent, extra: [] }))[0].label).toBe('confirmed')
    expect(checkQuotes.mock.calls[0][0][0]).toMatchObject({ asked: 'We would plan 5 pages. Is that right?', reading: 'Pages: 5 pages', words: 'yes' })
  })
  test('"whatever you think is best" confirms nothing', async () => {
    says({ pages: { answer: 5, quote: 'whatever you think is best' } })
    checkQuotes.mockResolvedValue({ pages: 'unrelated' })
    expect(await readReply({ reply: 'whatever you think is best', sent, extra: [] })).toEqual([])
  })
  test('an invented quote or a range confirms nothing', async () => {
    says({ pages: { answer: 5, quote: '5 to 8 pages' }, payments: { answer: 'yes', quote: 'we take cards' } })
    const got = await readReply({ reply: '5 to 8 pages', sent, extra: [] })
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ id: 'pages', label: 'unclear', question: 'You wrote “5 to 8 pages”. How many pages exactly, and which ones?' })
  })
  test('when the check is down, it fails instead of guessing', async () => {
    says({ pages: { answer: 5, quote: '5 pages' } })
    checkQuotes.mockResolvedValue({ pages: 'failed' })
    await expect(readReply({ reply: '5 pages', sent, extra: [] })).rejects.toThrow(AiError)
  })
})

describe('mergeReply', () => {
  const answer = (id: string, value: string, quote: string, label: Label = 'confirmed') => p(id, label, { value, quote, from: 'reply' })
  test('a new answer clears its marker and its question', () => {
    const r = mergeReply(review(p('pages', 'open'), p('payments', 'open')), [answer('pages', '5', '5 pages')])
    expect(r.points.map(x => x.label)).toEqual(['confirmed', 'open'])
    expect(buildBrief(r).questions.map(q => q.id)).toEqual(['payments'])
  })
  test('a contradiction makes a confirmed point unclear and shows the newer words', () => {
    const before = p('pages', 'confirmed', { quote: '4 pages', answers: [{ reader: 'shop', answer: '4' }] })
    expect(mergeReply(review(before), [answer('pages', '6', 'make it 6 pages')]).points[0]).toMatchObject({
      label: 'unclear', quote: 'make it 6 pages', question: 'First you wrote “4 pages”, then “make it 6 pages”. Which one is right?',
    })
  })
  test('repeating a confirmed answer changes nothing', () => {
    const before = p('deadline', 'confirmed', { quote: 'by Friday', answers: [{ reader: 'shop', answer: '2' }] })
    expect(mergeReply(review(before), [answer('deadline', '1', 'Friday')]).points[0]).toBe(before)
  })
  test('sharing a site they like settles every word about the look', () => {
    const vague = p('vague-0', 'unclear', { kind: 'vague', title: 'modern', quote: 'modern', question: null })
    const b = buildBrief(mergeReply(review(vague), [{ ...answer('look', '', 'I like the Blue Tokai site'), title: 'Look and feel' }]))
    expect(b.questions).toEqual([])
    expect(b.fields).toEqual([{ id: 'look', title: 'Look and feel', value: 'I like the Blue Tokai site' }])
  })
})

describe('POST /api/reply', () => {
  const post = (body: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }))
  test('hides contact details and returns points', async () => {
    says({ pages: { answer: 5, quote: '5 pages' } })
    const res = await post({ reply: '5 pages. Call 98765 43210', sent, extra: [] })
    expect((await res.json()).points).toHaveLength(1)
    expect(callClaude.mock.calls[0][0].user).not.toContain('98765')
  })
  test('an AI failure is a 502 with a plain code', async () => {
    callClaude.mockRejectedValue(new AiError('x'))
    const res = await post({ reply: '5 pages', sent, extra: [] })
    expect([res.status, await res.json()]).toEqual([502, { error: 'ai_failed' }])
  })
  test.each([{ reply: '', sent, extra: [] }, { reply: 'a'.repeat(6001), sent, extra: [] }, { reply: 'ok then', sent: 5, extra: [] }, { reply: 'ok then', sent, extra: Array(20).fill({ id: 'x', title: 'x', question: 'x' }) }, null])(
    'rejects bad input', async body => expect((await post(body)).status).toBe(400))
})
