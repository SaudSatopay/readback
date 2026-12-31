/** Two answers in one message. A rival site caught "15k" and later "20k max"; Readback had confirmed both. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { DECISIONS } from '@/lib/decisions'
import { rulesOnly } from '@/lib/rules-only'
import { segments } from '@/lib/segments'
import { newSession, view } from '@/lib/session'
import type { Review, Verdict } from '@/lib/types'
import { painted } from '@/lib/words'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes }))
const { runReview } = await import('@/lib/review')

type Item = [text: string, quote: string, category?: string]
/** A first message with made-up AI answers, where the check agrees with everything. */
const first = async (message: string, items: Item[] = [], said: Record<string, [string | number, string]> = {}, asked: Item[] = []): Promise<Review> => {
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: said[d.id]?.[0] ?? (d.answers === 'number' ? 5 : d.answers[0]), quote: said[d.id]?.[1] ?? null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list')
    ? { scope: 'website', items: items.map(([text, quote, category = 'constraint']) => ({ category, text, quote })), wishes: [], asked: asked.map(([text, quote]) => ({ text, quote })) } : plan))
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles' as Verdict])))
  return runReview(message, () => {})
}
const rows = (r: Review, m = 'm') => view(newSession(m, r)).rows
const open = (r: Review) => rows(r).filter(x => x.state !== 'confirmed' && x.quote).map(x => x.question)
const sure = (r: Review) => rows(r).filter(x => x.state === 'confirmed').map(x => x.quote)
beforeEach(() => { callClaude.mockReset(); checkQuotes.mockReset() })

describe('two different budgets', () => {
  const message = 'Site for our clinic. Our budget is 15k. Photos are ready. Budget is 20k max.'
  const both: Item[] = [['Budget', 'Our budget is 15k'], ['Budget', 'Budget is 20k max']]
  const asks = 'You wrote “Our budget is 15k” and also “Budget is 20k max”. Which one is right?'

  test('neither is confirmed, and one question quotes both', async () => {
    const r = await first(message, both)
    expect(sure(r)).toEqual([])
    expect(open(r)).toEqual([asks])
    expect(buildBrief(r).reply).toContain(asks)
    expect(buildBrief(r).fields.filter(f => f.title === 'Budget')).toEqual([{ id: 'stated-0', title: 'Budget', value: 'To be confirmed' }])
  })
  test('also when the AI lists only one of them, or none', async () => {
    expect(open(await first(message, [both[1]]))).toEqual([asks])
    expect(open(await first(message))).toEqual([asks])
    expect(open(rulesOnly(message))).toEqual([asks])
  })
  test('both places are marked in the message, and the headline says why', async () => {
    const r = await first(message, both)
    expect(segments(message, r.points).filter(s => s.point).map(s => s.text)).toEqual(['Our budget is 15k', 'Budget is 20k max'])
    expect(painted(rows(r).find(x => x.title === 'Budget')!)).toBe('They said both.')
  })
  test.each([
    ['the same sum in two ways', 'Our budget is ₹40,000. So the total budget is 40k.'],
    ['a price for something else', 'Our budget is 40k. The logo budget is 5k.'],
    ['a yearly cost', 'Our budget is 40k. We can pay 3k per year for hosting.'],
    ['an advance', 'Our budget is 40k. We can pay 10k in advance.'],
    ['a condition', 'Our budget is 40k. If needed we can spend 50k.'],
    ['an old quote', 'Our budget is 40k. The last agency had a budget of 90k.'],
    ['one sentence with a range', 'Our budget is 15k to 20k.'],
    ['a product price', 'Our budget is 40k. A cake costs ₹500.'],
    ['a budget and a phase', 'The budget is 40k. For phase 2 the budget is 60k.'],
  ])('%s is no clash', async (_, m) => {
    expect((await first(`We need a site. ${m}`, [])).points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test('a question about a lower price stays a question to the user', async () => {
    const r = await first('Need a site. Can you do it under 15k? Our budget is 20k max.', [['Budget', 'Our budget is 20k max']], {}, [['Price', 'Can you do it under 15k?']])
    expect(sure(r)).toEqual(['Our budget is 20k max'])
    expect(view(newSession('m', r)).waiting).toEqual(['Can you do it under 15k?'])
  })
})

describe('two different page counts or dates', () => {
  test('pages', async () => {
    const m = 'We need a site with 5 pages. It is for a gym. Just 3 pages please.'
    const asks = 'You wrote “5 pages” and also “3 pages”. Which one is right?'
    expect(open(await first(m, [], { pages: [5, 'We need a site with 5 pages'] }))).toEqual([asks])
    expect(open(rulesOnly(m))).toEqual([asks])
  })
  test('dates, also with "before"', async () => {
    const m = 'Launch the site by 15 March. We sell cakes. It must be live before 1 March.'
    const asks = 'You wrote “by 15 March” and also “before 1 March”. Which one is right?'
    expect(open(await first(m, [], { deadline: [60, 'Launch the site by 15 March'] }))).toEqual([asks])
  })
  test.each([
    ['the same date twice', 'Launch the site by 15 March. It must be live by 15 March 2027.'],
    ['a draft first', 'Show us a draft of the site by 1 March. It must be live by 15 March.'],
    ['a date for photos', 'We send photos by 1 March. The site must be live by 15 March.'],
  ])('%s is not asked as "which one"', async (_, m) => {
    const r = await first(m, [], { deadline: [60, m.split('. ')[1].replace(/\.$/, '')] })
    expect(JSON.stringify(r)).not.toContain('Which one is right?')
  })
  test.each([
    ['one page for each service', 'The site has 5 pages. We want one page for each service.'],
    ['more pages later', 'The site has 5 pages. Later we add 3 pages.'],
    ['their current site', 'Our current site has 12 pages. The new site needs 5 pages.'],
  ])('%s is not asked as "which one"', async (_, m) => {
    expect(JSON.stringify(await first(m, [], { pages: [5, m.includes('new') ? 'The new site needs 5 pages' : 'The site has 5 pages'] }))).not.toContain('Which one is right?')
  })
})

describe('online payments, wanted and ruled out', () => {
  const asks = (a: string, b: string) => `You wrote “${a}” and also “${b}”. Should visitors be able to pay on the site?`
  test('one question quotes both, also when the readers saw only one side', async () => {
    const m = 'Shop site. No online payments. We ship by post. Customers must pay online.'
    for (const said of ['No online payments', 'Customers must pay online']) {
      const r = await first(m, [['Online payment', 'Customers must pay online', 'feature']], { payments: [said.startsWith('No') ? 'no' : 'yes', said] })
      expect(sure(r)).toEqual([])
      expect(open(r)).toEqual([asks('No online payments', 'Customers must pay online')])
    }
    expect(open(rulesOnly(m))).toEqual([asks('No online payments', 'Customers must pay online')])
  })
  test('two halves of one sentence', async () => {
    const m = 'Shop site. We want no online payments, but customers should pay on the website.'
    expect(open(await first(m))).toEqual([asks('We want no online payments', 'customers should pay on the website')])
  })
  test.each([
    'No online orders. Customers must pay online.', 'We used to take online payments. No online payments now.', 'Could we take online payments? No online payments for now.',
    'No online payments. We don’t accept payments online.', 'We need online payments. Customers must pay online.', 'No online payments. We will pay you online for the website.',
    'No online payments. If it grows, customers could pay online.', 'Online payments are not required. Customers may pay online.', 'No online payments. Patients pay at the clinic.', 'No online payments. Maybe customers pay online later.',
  ])('no clash in: %s', async m => {
    expect(JSON.stringify(await first(`Shop site. ${m}`, [], { payments: ['no', m.split('. ')[0]] }))).not.toContain('and also')
  })
})

describe('wanted and ruled out', () => {
  test('a blog and no blog', async () => {
    const r = await first('Gym site. We need a blog. Call me. We do not want a blog.', [['Blog', 'We need a blog', 'feature'], ['No blog', 'We do not want a blog']])
    expect(sure(r)).toEqual([])
    expect(open(r)).toEqual(['You wrote “We need a blog” and also “We do not want a blog”. Which one is right?'])
    expect(buildBrief(r).checklist).toEqual([])
  })
  test('also when the AI lists only one side, as the real one did', async () => {
    const m = 'Gym site. We need a blog. Call me. We do not want a blog.', asks = 'You wrote “We need a blog” and also “We do not want a blog”. Which one is right?'
    const no = await first(m, [['No blog', 'We do not want a blog']]), yes = await first(m, [['Blog', 'We need a blog', 'feature']])
    for (const r of [no, yes]) {
      expect(sure(r)).toEqual([])
      expect(open(r)).toEqual([asks])
      expect(rows(r).find(x => x.quote)!.title).toBe('Blog')
    }
  })
  test.each([
    'Gym site. Do you need a blog? We do not want a blog.', 'Gym site. If we need a blog, we will say so. We do not want a blog.', 'Gym site. Other gyms need a blog. We do not want a blog.', 'Gym site. We may want a blog later. We do not want a blog.',
  ])('one side that is no request is no clash: %s', async m => {
    expect(sure(await first(m, [['No blog', 'We do not want a blog']]))).toEqual(['We do not want a blog'])
  })
  test.each<[string, Item[]]>([
    ['Shop site. We need a blog. We have no blog yet.', [['Blog', 'We need a blog', 'feature'], ['No blog', 'We have no blog yet']]],
    ['Shop site. We need online booking. No online orders.', [['Booking', 'We need online booking', 'feature'], ['No online orders', 'No online orders']]],
    ['Shop site. We need an admin login. No customer login.', [['Admin login', 'We need an admin login', 'feature'], ['No customer login', 'No customer login']]],
  ])('no clash in: %s', async (m, items) => {
    expect(JSON.stringify(await first(m, items))).not.toContain('Which one is right?')
  })
})

test('a clash can only lower a label: nothing new gets confirmed', async () => {
  const r = await first('Site for a gym. Our budget is 15k. Budget is 20k max. 4 pages.', [['Budget', 'Our budget is 15k'], ['Budget', 'Budget is 20k max']], { pages: [4, '4 pages'] })
  expect(sure(r)).toEqual(['4 pages'])
})

test('a sentence about money and a date is not quoted back to ask what "finished" means', async () => {
  const quote = 'My budget is 25,000 rupees and it has to be live before Diwali'
  callClaude.mockReset(); checkQuotes.mockReset()
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.id === 'finished_when' ? 'site_live' : d.answers[0], quote: d.id === 'finished_when' ? quote : d.id === 'deadline' ? 'live before Diwali' : null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [{ category: 'constraint', text: 'Budget', quote: 'My budget is 25,000 rupees' }], wishes: [], asked: [] } : plan))
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, ['finished_when', 'deadline'].includes(i.id) ? 'partly' : 'settles'])))
  const r = await runReview(`Hi, we need a website for our bakery. ${quote}.`, () => {})
  const of = (id: string) => r.points.find(p => p.id === id)!
  expect(of('finished_when')).toMatchObject({ label: 'unclear', question: 'What has to be true for you to call this finished?' })
  expect(of('deadline').question).toContain('live before Diwali')
})
