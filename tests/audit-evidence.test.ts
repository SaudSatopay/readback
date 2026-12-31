/** The audit, part B: a real quote settles only what it talks about. The five readers and the check are faked to agree, and code must still refuse. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { DECISIONS, decision } from '@/lib/decisions'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', async () => ({ checkQuotes, checkReply: (await import('./judge')).viaQuotes(checkQuotes) }))
const { runReview } = await import('@/lib/review')

type Answer = { answer: string | number; quote: string | null }
const review = async (message: string, some: Record<string, Answer> = {}, items: object[] = []) => {
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items }
    : { ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[0], quote: null }])), ...some }))
  const r = await runReview(message, () => {})
  return { r, of: (id: string) => r.points.find(p => p.id === id)! }
}
beforeEach(() => { checkQuotes.mockReset().mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles']))) })

const BAKERY = 'Build a website for my bakery. Exactly 3 pages: Home, Menu and Contact. No online orders. We will supply all text and photos. Launch by 15 March 2027. Include two rounds of revisions. Budget ₹40,000. You handle hosting.'

describe('B1: ordering is not paying', () => {
  test('"No online orders" leaves payments open, and is kept as its own detail', async () => {
    const { r, of } = await review(BAKERY, { payments: { answer: 'no', quote: 'No online orders' } }, [{ category: 'constraint', text: 'Online orders', quote: 'No online orders' }])
    expect(of('payments').label).not.toBe('confirmed')
    expect(of('payments').question).toBe('Should visitors be able to pay on the site?')
    expect(r.points.find(p => p.kind === 'stated')).toMatchObject({ label: 'confirmed', quote: 'No online orders' })
  })
  test.each([
    ['No payments on the site.', 'no', 'No payments on the site'],
    ['No online orders. Visitors must pay deposits on our website.', 'yes', 'Visitors must pay deposits on our website'],
    ['Customers must be able to pay by UPI.', 'yes', 'Customers must be able to pay by UPI'],
    ['We need donations through the site.', 'yes', 'We need donations through the site'],
  ])('%s is about paying', async (message, answer, quote) => {
    expect((await review(`A website for us. ${message}`, { payments: { answer, quote } })).of('payments')).toMatchObject({ label: 'confirmed', quote })
  })
  test.each([
    ['Customers add products to a cart and choose home delivery.', 'yes', 'Customers add products to a cart'],
    ['We want an online store for candles.', 'yes', 'We want an online store'],
    ['We only accept enquiries through WhatsApp.', 'no', 'We only accept enquiries through WhatsApp'],
  ])('%s is not', async (message, answer, quote) => {
    expect((await review(message, { payments: { answer, quote } })).of('payments').label).not.toBe('confirmed')
  })
  test('money words without a channel ask about the channel', () => {
    expect(decision('payments')!.ask.unclear('We need online deposits for phone orders')).toBe('You wrote “We need online deposits for phone orders”. Should people pay on the site itself, or through a separate payment link?')
    expect(decision('payments')!.ask.unclear('add products to a cart')).toMatch(/Should visitors be able to pay on the site\?$/)
  })
  test('the check is told that ordering is not paying', () => {
    expect(decision('payments')!.check('no')).toMatch(/order/i)
    expect(decision('payments')!.check('yes')).toMatch(/cart|order/i)
  })
})

describe('B2: photos say nothing about a logo', () => {
  test('supplied photos settle photos only', async () => {
    const quote = 'We will supply all text and photos'
    const { r, of } = await review(BAKERY, { photos_by: { answer: 'client', quote }, logo: { answer: 'has_one', quote } })
    expect(of('photos_by')).toMatchObject({ label: 'confirmed', title: 'Photos', quote })
    expect(of('logo').label).not.toBe('confirmed')
    expect(of('logo').question).toBe('Do you already have a logo?')
    expect(buildBrief(r).fields.find(f => f.id === 'logo')).toMatchObject({ title: 'Logo', value: 'To be confirmed' })
  })
  test.each([
    ['We already have a logo.', 'has_one'], ['Use stock images. We will provide the logo.', 'has_one'], ['You need to create the logo. We will send the pictures.', 'needs_one'],
  ])('%s settles the logo', async (message, answer) => {
    const quote = message.split('. ').find(s => /logo/.test(s))!.replace(/\.$/, '')
    expect((await review(`A website. ${message}`, { logo: { answer, quote } })).of('logo')).toMatchObject({ label: 'confirmed', quote })
  })
  test('a logo quote does not settle the photos', async () => {
    expect((await review('A website. We already have a logo.', { photos_by: { answer: 'client', quote: 'We already have a logo' } })).of('photos_by').label).not.toBe('confirmed')
  })
  test('when both are open they share one question, so the reply does not grow', async () => {
    const { r } = await review('Build a website.')
    const q = buildBrief(r).questions
    expect(q.map(x => x.text)).toContain('Who will supply the photos, and do you already have a logo?')
    expect(q.filter(x => /logo/.test(x.text))).toHaveLength(1)
  })
})

describe('M4: a page count must fit its own list', () => {
  test('"four pages: Home, Services, About" is not settled', async () => {
    const quote = 'four pages: Home, Services, About'
    const p = (await review(`We need ${quote}.`, { pages: { answer: 4, quote } })).of('pages')
    expect(p).toMatchObject({ label: 'unclear' })
    expect(p.question).toBe('You wrote “four pages: Home, Services, About”. That names 3 pages. Which others do you need?')
  })
  test.each(['Exactly 3 pages: Home, Menu and Contact', '4 pages (Home, Classes, Prices and Contact)', 'five pages', 'Home, About and Contact'])('%s is fine', async quote => {
    expect((await review(`We need ${quote}. Thanks.`, { pages: { answer: 3, quote } })).of('pages').label).toBe('confirmed')
  })
})
