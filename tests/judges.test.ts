/** Faults that four blind judges found on 31 December, each one with the words that showed it. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Heard, Missed } from '@/lib/ai/check'
import { buildBrief } from '@/lib/brief'
import { undecided } from '@/lib/change'
import { DECISIONS, decision } from '@/lib/decisions'
import { pageNames } from '@/lib/pages'
import { withReplyWords } from '@/lib/request'
import { afterReply, newSession, upgrade, view, type Session } from '@/lib/session'
import type { Does, Point, Review, Verdict } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn(), checkReply = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes, checkReply }))
const { runReview } = await import('@/lib/review')
const { readAnswer } = await import('@/lib/reply')

interface Item { category: string; text: string; quote: string }
interface Extracted { scope?: string; items?: Item[]; wishes?: { text: string; quote: string }[]; asked?: { text: string; quote: string }[] }
/** A first message with made-up AI answers. The check agrees unless told otherwise. */
const first = async (message: string, said: Record<string, [string | number, string]>, x: Extracted = {}, verdicts: Record<string, Verdict> = {}): Promise<Review> => {
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: said[d.id]?.[0] ?? (d.answers === 'number' ? 5 : d.answers[0]), quote: said[d.id]?.[1] ?? null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [], wishes: [], asked: [], ...x } : plan))
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, verdicts[i.id] ?? 'settles'])))
  return runReview(message, () => {})
}
const rows = (r: Review) => view(newSession('m', r)).rows
const values = (r: Review) => Object.fromEntries(rows(r).map(x => [x.title, `${x.state}: ${x.state === 'confirmed' ? x.value : x.quote ?? ''}`]))
beforeEach(() => { callClaude.mockReset(); checkQuotes.mockReset(); checkReply.mockReset() })

describe('two requests in one sentence both reach the brief', () => {
  const clinic = 'Need a clean website with online appointment booking and a WhatsApp button.'
  test('a WhatsApp button beside a booking', async () => {
    const got = values(await first(clinic, {}, { items: [{ category: 'feature', text: 'Online appointment booking', quote: clinic }, { category: 'feature', text: 'WhatsApp button', quote: clinic }] }))
    expect(got['Online appointment booking']).toBe('confirmed: online appointment booking')
    expect(got['WhatsApp button']).toBe('confirmed: a WhatsApp button')
  })
  test('one request beside a vague word is not vague itself', async () => {
    const got = values(await first('Need a clean website with a booking calendar.', {}, { items: [{ category: 'feature', text: 'Booking calendar', quote: 'a clean website with a booking calendar' }] }))
    expect(got['Booking calendar']).toBe('confirmed: a booking calendar')
  })
  test('the same request found twice is still one line', async () => {
    const got = await first('We want a blog on the site.', {}, { items: [{ category: 'feature', text: 'Blog', quote: 'We want a blog' }, { category: 'feature', text: 'A blog', quote: 'We want a blog on the site' }] })
    expect(got.points.filter(p => p.kind === 'stated')).toHaveLength(1)
  })
  test('a sentence that no comma or "and" divides stays whole', async () => {
    const quote = 'Budget is 35k max, half now and half after'
    expect(values(await first(`${quote}. Site please.`, {}, { items: [{ category: 'constraint', text: 'Budget', quote }] })).Budget).toBe(`confirmed: ${quote}`)
  })
})

describe('a request that shares its sentence with a settled point gets its own line', () => {
  test('WordPress beside the deadline', async () => {
    const quote = 'We need a WordPress website for our bakery live by 15 March 2027'
    const got = values(await first(`${quote}.`, { deadline: [74, quote], finished_when: ['site_live', quote] }, { items: [{ category: 'constraint', text: 'WordPress', quote }] }, { finished_when: 'partly' }))
    expect(got.WordPress).toBe('confirmed: WordPress')
  })
  test('booking beside payments', async () => {
    const quote = 'People should be able to book a workshop and pay online, UPI is a must'
    const got = values(await first(`We need a site. ${quote}.`, { payments: ['yes', quote] }, { items: [{ category: 'feature', text: 'Workshop booking', quote }, { category: 'constraint', text: 'UPI payment', quote: 'UPI is a must' }] }))
    expect(got.Payments).toBe(`confirmed: ${quote}`)
    expect(got['book a workshop'] ?? got['Workshop booking']).toBe('confirmed: People should be able to book a workshop')
    expect(Object.keys(got).filter(t => /UPI/.test(t))).toEqual([])
  })
  test.each([
    ['We need a website', 'Gym website'], ['We need a website for our shop', 'Website for shop'], ['5 pages for our gym', 'Gym website'], ['We want a new site for my bakery', 'Bakery site'], ['We need a website with 5 pages for our gym', 'Website for gym'],
  ])('the job itself is not a detail: %s', async (quote, text) => {
    expect((await first(`${quote}. Thanks.`, {}, { items: [{ category: 'deliverable', text, quote }] })).points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test.each([
    ['Our budget is ₹45,000', 'Budget'], ['We need hosting', 'Hosting'], ['We need a domain and hosting', 'Domain and hosting'], ['We need a WordPress website for our bakery', 'WordPress'], ['an online shop with 40 products', 'Product count'], ['We need an admin panel', 'Admin panel'], ['We need a Hindi website', 'Hindi'],
  ])('but this is one: %s', async (quote, text) => {
    expect((await first(`${quote}. Thanks.`, {}, { items: [{ category: 'constraint', text, quote }] })).points.filter(p => p.kind === 'stated').map(p => p.label)).toEqual(['confirmed'])
  })
  test('a piece of a detail that is already there is not a second one', async () => {
    const budget = 'Budget is ₹50,000 including hosting but excluding domain charges'
    const got = async (items: Item[]) => rows(await first(`We want a site. ${items[0].quote}.`, {}, { items })).filter(r => r.point?.kind === 'stated').map(r => r.value)
    expect(await got([{ category: 'constraint', text: 'Budget', quote: budget }, { category: 'constraint', text: 'Budget including hosting', quote: 'Budget is ₹50,000 including hosting' }])).toEqual([budget])
  })
  test('a whole sentence and one request inside it are two requests', async () => {
    const whole = 'Need a site with online booking and a WhatsApp button'
    const got = rows(await first(`${whole}.`, {}, { items: [{ category: 'feature', text: 'Online booking', quote: whole }, { category: 'feature', text: 'WhatsApp button', quote: 'a WhatsApp button' }] })).filter(r => r.point?.kind === 'stated')
    expect(got.map(r => r.title)).toEqual(['Online booking', 'WhatsApp button'])
  })
  test('what the client rules out and what they want both stay', async () => {
    const got = values(await first('We don’t need a blog, but we need a news section.', {}, { items: [{ category: 'constraint', text: 'No blog', quote: 'We don’t need a blog' }, { category: 'feature', text: 'News section', quote: 'we need a news section' }] }))
    expect(Object.values(got).filter(v => /blog|news/.test(v))).toEqual(['confirmed: We don’t need a blog', 'confirmed: we need a news section'])
  })
  test('a quote does not start with "and" or a dash', async () => {
    const got = await first('Show price and stock availability.\n- Selling guide\nOn our site.', {}, { items: [{ category: 'feature', text: 'Stock availability', quote: 'and stock availability' }, { category: 'feature', text: 'Selling guide', quote: '- Selling guide' }] })
    expect(got.points.filter(p => p.kind === 'stated').map(p => p.quote)).toEqual(['stock availability', 'Selling guide'])
  })
  test('the page list does not come back as a detail', async () => {
    const quote = 'Five pages: Home, Workshops, Gallery, About and Contact'
    expect((await first(`We need a site. ${quote}.`, { pages: [5, quote] }, { items: [{ category: 'deliverable', text: 'Five pages', quote }] })).points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test('words about the look stay with the question about the look', async () => {
    const quote = 'Look and feel should be earthy and premium, not like a template'
    const r = await first(`We need a site. ${quote}.`, {}, { items: [{ category: 'constraint', text: 'Earthy premium look', quote }] })
    expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
    expect(view(newSession('m', r)).rows.find(x => x.id === 'look')).toMatchObject({ state: 'unclear' })
  })
  test('a festival says more about the date than "asap"', async () => {
    const quote = 'Diwali orders start soon so before that pls'
    const r = await first(`Need a site asap. ${quote}.`, {}, { items: [{ category: 'date', text: 'Before Diwali', quote }] })
    expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
    expect(r.points.find(p => p.id === 'deadline')).toMatchObject({ label: 'unclear', quote, question: `You wrote “${quote}”. What date do you need this by?` })
  })
  test('what a form asks for belongs to the form', async () => {
    const quote = 'a form that asks for name, phone number and preferred time'
    const got = await first(`We need a site with ${quote}.`, { enquiry_form: ['yes', quote] }, { items: [{ category: 'feature', text: 'Preferred time', quote }] })
    expect(got.points.filter(p => p.kind === 'stated')).toEqual([])
  })
})

describe('when unsure, nothing is cut and nothing is dropped', () => {
  const kept = async (message: string, items: Item[], said: Record<string, [string | number, string]> = {}, more: Extracted = {}, verdicts: Record<string, Verdict> = {}) =>
    rows(await first(message, said, { items, ...more }, verdicts)).filter(r => r.point?.kind === 'stated').map(r => `${r.title}: ${r.point!.quote}`)
  const item = (text: string, quote: string, category = 'feature'): Item => ({ category, text, quote })
  test('a price keeps all its digits', async () => {
    const five = 'Exactly 5 pages, total cost ₹45,000'
    expect(await kept(`${five}.`, [item('Total cost', five, 'constraint')], { pages: [5, five] })).toEqual([expect.stringContaining('₹45,000')])
    const tours = 'Day tours cost ₹2,500 per person and night tours cost ₹3,200'
    for (const line of await kept(`Site for tours. ${tours}.`, [item('Day tours', tours), item('Night tours', tours)])) expect(line).toMatch(/₹(?:2,500|3,200)/)
  })
  test.each([
    ['Budget is ₹40,000, paid when the site is live on our domain', 'Budget', 'finished_when', 'site_live'], ['Domain and hosting are ready, site must be live by 10 May 2027', 'Domain and hosting', 'deadline', 74],
    ['We will send the text and need a live chat', 'Live chat', 'text_by', 'client'], ['with a contact form and a live chat', 'Live chat', 'enquiry_form', 'yes'],
  ] as const)('a settled neighbour swallows nothing: %s', async (quote, text, id, answer) => {
    expect(await kept(`We need a site. ${quote}.`, [item(text, quote, 'constraint')], { [id]: [answer, quote] })).toHaveLength(1)
  })
  test.each([['We need a website for our gym with online class booking', 'Class booking'], ['Need a website for ₹40,000', 'Budget'], ['I want a website for my salon in Marathi', 'Marathi']])('more than the job itself: %s', async (quote, text) => {
    expect(await kept(`${quote}. Thanks.`, [item(text, quote)])).toHaveLength(1)
  })
  test('a "no" stays with everything it rules out', async () => {
    const quote = 'We don’t want popups, ads and autoplay videos'
    expect(await kept(`Site please. ${quote}.`, [item('No popups', quote), item('No ads', quote), item('No autoplay videos', quote)])).toEqual([`${quote}: ${quote}`])
  })
  test('a taste word beside a real request does not hide it', async () => {
    expect(await kept('We want a clean design with a booking calendar.', [item('Booking calendar', 'a clean design with a booking calendar')])).toHaveLength(1)
    expect(await kept('Premium look in green and gold.', [item('Green and gold', 'Premium look in green and gold')])).toHaveLength(1)
  })
  test('requests inside a question to the user stay', async () => {
    const quote = 'can you make a site with table booking and a photo gallery for under 20k?'
    const got = await kept(quote, [item('Table booking', quote), item('Photo gallery', quote), item('Budget', quote, 'constraint')], {}, { asked: [{ text: 'Price', quote }] })
    expect(got.filter(l => /^(?:Table booking|Photo gallery)/.test(l))).toHaveLength(2)
  })
  test('a list is cut into its parts, without the joining words', async () => {
    const quote = 'Need a site with menu, table booking, and a Google map; also a Zomato link'
    expect(await kept(`${quote}.`, ['Menu', 'Table booking', 'Google map', 'Zomato link'].map(t => item(t, quote)))).toEqual(['Menu: menu', 'Table booking: table booking', 'Google map: a Google map', 'Zomato link: a Zomato link'])
  })
  test('a wish about hosting is a wish', async () => {
    const quote = 'Maybe you could also take care of hosting?'
    expect(await kept(`Site please. ${quote}`, [], {}, { wishes: [{ text: 'Hosting', quote }] })).toHaveLength(1)
  })
  test('a longer request keeps its parts when one of them has its own line', async () => {
    const quote = 'a booking page with time slots, SMS reminders and a cancel button'
    expect((await kept(`We need ${quote}.`, [item('Booking page', quote), item('Cancel button', 'a cancel button')])).join()).toMatch(/time slots.*SMS reminders/)
  })
  test('only "asap" gives way to an occasion, and only for the site itself', async () => {
    for (const quote of ['Please send your quote by Friday', 'Photos will reach you before Sunday', 'Lunch is served until 3 pm']) {
      const r = await first(`We need a site. ${quote}.`, {}, { items: [item('Date', quote, 'date')] })
      expect(r.points.find(p => p.id === 'deadline')!.question).toBe('What date do you need this by?')
      expect(r.points.some(p => p.kind === 'stated' && p.quote === quote)).toBe(true)
    }
    const s = await first('We need a site asap. Please send your quote by Friday.', {}, { items: [item('Quote date', 'Please send your quote by Friday', 'date')] })
    expect(s.points.find(p => p.id === 'deadline')!.quote).toBe('asap')
  })
})

describe('a split between readers never settles too much', () => {
  const votes = async (list: [string, string][], message: string, id: string, verdict: (question: string) => Verdict) => {
    let n = 0
    callClaude.mockImplementation(async ({ system }: { system: string }) => {
      if (system.startsWith('You list')) return { scope: 'website', items: [] }
      const [answer, quote] = list[n++ % list.length]
      return Object.fromEntries(DECISIONS.map(d => [d.id, d.id === id ? { answer, quote } : { answer: d.answers === 'number' ? 5 : d.answers[0], quote: null }]))
    })
    checkQuotes.mockImplementation(async (all: { id: string; question: string }[]) => Object.fromEntries(all.map(i => [i.id, verdict(i.question)])))
    return (await runReview(message, () => {})).points.find(p => p.id === id)!
  }
  const both = 'We have a logo. But it looks dated, please make a new logo'
  test('"we have a logo, but make a new one" is not simply "has a logo"', async () => {
    const got = await votes([['has_one', 'We have a logo'], ['has_one', both], ['has_one', 'We have a logo'], ['needs_one', both], ['needs_one', 'please make a new logo']], `Site please. ${both}.`, 'logo', q => (/already has/.test(q) ? 'settles' : 'unrelated'))
    expect(got.label).toBe('unclear')
  })
  test('without punctuation, a word far in front does not make a quote about payments', async () => {
    const got = await votes([['no', 'no online orders']], 'need a site i will pay you half in advance no online orders', 'payments', () => 'settles')
    expect(got.quote).toBeNull()
  })
  test.each(['I pay the balance once everything is up and running', 'Job is over once customers can order on it'])('says when the job ends: %s', async quote => {
    expect((await first(`We need a site. ${quote}.`, { finished_when: ['site_live', quote] })).points.find(p => p.id === 'finished_when')!.label).toBe('confirmed')
  })
  test('"working on phones" is no half answer about finishing', async () => {
    const got = await votes([['site_live', 'It should be working on phones also'], ['client_approves', 'It should be working on phones also']], 'We need a site. It should be working on phones also.', 'finished_when', () => 'unrelated')
    expect(got.quote).toBeNull()
  })
})

describe('a heading or a lead-in counts as part of the quote', () => {
  test.each([
    ['Photos - we have around 200 on the phone, you can pick.', 'we have around 200 on the phone, you can pick'],
    ['Photos? We have plenty of our own.', 'We have plenty of our own'],
    ['The photos I already told you, take them from my phone.', 'take them from my phone'],
  ])('%s', async (sentence, quote) => {
    expect((await first(`We need a website. ${sentence}`, { photos_by: ['client', quote] })).points.find(p => p.id === 'photos_by')).toMatchObject({ label: 'confirmed', quote })
  })
  test('when readers take the same words in two ways, the point is unclear, not missing', async () => {
    const plan = (answer: string) => Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.id === 'photos_by' ? answer : d.answers === 'number' ? 5 : d.answers[0], quote: d.id === 'photos_by' ? 'around 200 on the phone, you can pick' : null }]))
    let n = 0
    callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [] } : plan(n++ % 2 ? 'client' : 'builder')))
    checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'unrelated'])))
    const { points } = await runReview('We need a website. Photos - around 200 on the phone, you can pick.', () => {})
    expect(points.find(p => p.id === 'photos_by')).toMatchObject({ label: 'unclear', question: 'You wrote “around 200 on the phone, you can pick”. Who will supply the photos?' })
  })
  describe('when readers split over the same words, the check judges both readings', () => {
    const split = async (verdicts: Record<string, Verdict>, quote = 'around 200 on the phone, you can pick') => {
      let n = 0
      callClaude.mockImplementation(async ({ system }: { system: string }) => {
        if (system.startsWith('You list')) return { scope: 'website', items: [] }
        const says = n++ < 3 ? 'builder' : 'client'
        return Object.fromEntries(DECISIONS.map(d => [d.id, d.id === 'photos_by' ? { answer: says, quote } : { answer: d.answers === 'number' ? 5 : d.answers[0], quote: null }]))
      })
      checkQuotes.mockImplementation(async (list: { id: string; question: string }[]) => Object.fromEntries(list.map(i => [i.id, verdicts[/client has or sends/.test(i.question) ? 'client' : 'builder']])))
      return (await runReview('We need a website. Photos - around 200 on the phone, you can pick.', () => {})).points.find(p => p.id === 'photos_by')!
    }
    test('one reading holds and the other falls: settled', async () => expect(await split({ client: 'settles', builder: 'unrelated' })).toMatchObject({ label: 'confirmed', quote: 'around 200 on the phone, you can pick' }))
    test('the checklist follows the reading that holds, not the majority', async () => expect(buildBrief({ mode: 'ai', scope: 'website', readers: 5, points: [await split({ client: 'settles', builder: 'unrelated' })] }).checklist).toEqual([]))
    test.each([['both hold', { client: 'settles', builder: 'settles' }], ['one only partly', { client: 'settles', builder: 'partly' }], ['neither', { client: 'partly', builder: 'unrelated' }], ['the check is down', { client: 'failed', builder: 'failed' }]] as [string, Record<string, Verdict>][])('%s: still unclear', async (_n, v) => expect((await split(v)).label).toBe('unclear'))
  })
  test('a sentence that never speaks of finishing is not half an answer about it', async () => {
    const quote = 'need a new website for my bakery asap'
    expect((await first(`${quote}.`, { finished_when: ['site_live', quote] }, {}, { finished_when: 'partly' })).points.find(p => p.id === 'finished_when')).toMatchObject({ label: 'assumed', quote: null })
  })
  test('"No online orders" still says nothing about payments, and photos nothing about a logo', async () => {
    const r = await first('We need a website. No online orders. We will send all photos.', { payments: ['no', 'No online orders'], logo: ['has_one', 'We will send all photos'] })
    for (const id of ['payments', 'logo']) expect(r.points.find(p => p.id === id)!.quote).toBeNull()
  })
})

describe('wishes and questions in the first message', () => {
  const message = 'We need a website. Could you maybe also do Instagram posts? Can you do it under 15k?'
  const x: Extracted = { items: [{ category: 'constraint', text: 'Budget', quote: 'Can you do it under 15k?' }], wishes: [{ text: 'Instagram posts', quote: 'Could you maybe also do Instagram posts?' }], asked: [{ text: 'Price', quote: 'Can you do it under 15k?' }] }
  test('a wish is unclear, and the reply asks if it should be included', async () => {
    const r = await first(message, {}, x)
    expect(rows(r).find(p => p.title === 'Instagram posts')).toMatchObject({ state: 'unclear', question: 'You wrote “Could you maybe also do Instagram posts?” Should this be included?' })
  })
  test('a question to the user is shown to them, never sent back, and never agreed', async () => {
    const r = await first(message, {}, x), v = view(newSession('m', r)), mine = v.rows.filter(p => /15k/.test(p.quote ?? ''))
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ state: 'unclear', question: null, asksYou: true })
    expect(v.reply).not.toMatch(/15k/)
    expect(v.waiting).toEqual(['Can you do it under 15k?'])
  })
  test('once the user answers it, the reply carries the answer', async () => {
    const r = await first(message, {}, x), s = newSession('m', r), id = view(s).rows.find(p => p.asksYou)!.id
    const v = view({ ...s, edits: { [id]: 'Yes, for up to 4 pages.' } })
    expect(v.reply).toContain('You asked “Can you do it under 15k?” Yes, for up to 4 pages.')
    expect(v.waiting).toEqual([])
  })
})

describe('other kinds of work', () => {
  const app = () => first('Need an Android app for our fest by 1 February. Logo we will send.', { deadline: [30, 'by 1 February'], logo: ['has_one', 'Logo we will send'] }, { scope: 'other' })
  test('no questions that only fit a website', async () => {
    const v = view(newSession('m', await app()))
    expect(v.reply).not.toMatch(/pages|pay on the site|contact form|edit the site/i)
    expect(v.rows.map(r => r.id)).toEqual(expect.arrayContaining(['deadline', 'logo', 'photos_by', 'revisions', 'finished_when']))
  })
  test('a later answer about pages still gets its line, and a refresh adds nothing', async () => {
    const r = await app(), page = { ...rows(r)[0].point!, id: 'pages', title: 'Pages', quote: '5 screens', value: '5', label: 'confirmed' as const, from: 'reply' as const, does: 'answers' as const }
    const s = newSession('m', r)
    expect(view({ ...s, ...afterReply(s, [page]) }).rows.find(x => x.id === 'pages')).toMatchObject({ value: '5 screens' })
    expect(upgrade(s).review.points).toHaveLength(r.points.length)
  })
})

describe('answers', () => {
  const open = (id: string): Point => ({ id, kind: 'decision', title: decision(id)!.title, label: 'open', category: decision(id)!.category, quote: null, span: null, answers: [], question: decision(id)!.ask.open, trace: null })
  const answer = async (s: Session, reply: string, said: Record<string, { answer: string | number | null; quote: string }>, judge: Record<string, Does> = {}, more: { missed?: Missed[]; asked?: { title: string; quote: string }[] } = {}) => {
    callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { asked: null, ...(said[d.id] ?? { answer: null, quote: null }) }])), look: { quote: null }, extra: [], more: [] })
    checkReply.mockImplementation(async ({ items }: { items: Heard[] }) => ({ results: Object.fromEntries(items.map(i => [i.id, { does: judge[i.id] ?? 'answers', now: null }])), missed: more.missed ?? [], asked: more.asked ?? [], failed: false }))
    const { points, unused } = await readAnswer({ reply, sent: 'x', extra: [] })
    return { v: view({ ...s, ...afterReply(s, withReplyWords(points, reply)) }), unused }
  }
  const s = () => newSession('m', { mode: 'ai', scope: 'website', readers: 5, points: [open('finished_when'), open('logo')] })
  test('"finished" may mean something that fits none of our three choices', async () => {
    const quote = 'It is finished when a customer can book and pay and Dev can add a workshop without calling you'
    const { v, unused } = await answer(s(), `${quote}.`, { finished_when: { answer: null, quote } })
    expect(v.rows.find(r => r.id === 'finished_when')).toMatchObject({ state: 'confirmed', value: quote })
    expect(unused).toEqual([])
  })
  test('"you make the logo na?" is a yes with a nod, not a question', async () => {
    for (const q of ['you make the logo na?', 'you make the logo, theek hai?', 'aap logo bana do haan?']) expect(undecided(q, q.replace(/,?\s*\S+(?:\s\S+)?\?$/, ''))).toBe(false)
    const { v } = await answer(s(), 'you make the logo na?', { logo: { answer: 'needs_one', quote: 'you make the logo na?' } })
    expect(v.rows.find(r => r.id === 'logo')).toMatchObject({ state: 'confirmed' })
  })
  test('a wish that stays a wish keeps its question', async () => {
    const quote = 'Could stretch to 55k if you also do the Instagram posts', wish: Point = { ...open('logo'), id: 'wish-0', kind: 'stated', title: 'Instagram posts', label: 'unclear', quote: 'Could you maybe also do Instagram posts?', question: 'You wrote “Could you maybe also do Instagram posts?” Should this be included?' }
    callClaude.mockResolvedValue({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: null, quote: null, asked: null }])), look: { quote: null }, extra: [{ id: 'wish-0', quote }], more: [] })
    checkReply.mockResolvedValue({ results: { 'wish-0': { does: 'partly', now: null } }, missed: [], asked: [], failed: false })
    const { points } = await readAnswer({ reply: `${quote}.`, sent: 'x', extra: [{ id: 'wish-0', title: wish.title, question: wish.question! }] })
    expect(points[0].question).toBe(`You wrote “${quote}”. Should this be included?`)
  })
  test('a question back to the user gets a line of its own', async () => {
    const { v } = await answer(s(), 'Logo is ready. When can you start?', { logo: { answer: 'has_one', quote: 'Logo is ready' } }, {}, { asked: [{ title: 'Start', quote: 'When can you start?' }] })
    expect(v.rows.find(r => r.asksYou)).toMatchObject({ quote: 'When can you start?', question: null })
    expect(v.waiting).toEqual(['When can you start?'])
  })
  test('a remark in brackets does not break a page list', () => expect(pageNames('4 pages: Home (with the gallery pictures), Workshops, About and Contact')).toEqual(['Home', 'Workshops', 'About', 'Contact']))
})

test('the checklist names every page and everything the builder must make', () => {
  const p = (id: string, quote: string, value: string): Point => ({ id, kind: 'decision', title: decision(id)!.title, label: 'confirmed', category: decision(id)!.category, quote, span: null, answers: [{ reader: 'shop', answer: value }], question: null, trace: null })
  const duty = (title: string, quote: string): Point => ({ ...p('logo', quote, ''), id: `stated-${title}`, kind: 'stated', title, category: 'responsibility', answers: [] })
  const b = buildBrief({ mode: 'ai', scope: 'website', readers: 5, points: [
    p('pages', '4 pages: Home, cake menu, Our Team and Contact page', '4'), p('text_by', 'you write the text', 'builder'), p('photos_by', 'we will send photos', 'client'), p('logo', 'you make the logo', 'needs_one'), duty('Hosting', 'You handle hosting'), duty('Domain', 'We own the domain'),
  ] })
  expect(b.checklist.map(t => t.text)).toEqual(['Home page', 'Cake menu page', 'Team page', 'Contact page', 'Write the page text', 'Make the logo', 'Hosting: “You handle hosting”'])
})
test('the checklist holds pages and work, not remarks', () => {
  const p = (id: string, quote: string, more: Partial<Point> = {}): Point => ({ id, kind: 'decision', title: decision(id)?.title ?? id, label: 'confirmed', category: decision(id)?.category ?? 'responsibility', quote, span: null, answers: [], question: null, trace: null, ...more })
  const list = (...points: Point[]) => buildBrief({ mode: 'ai', scope: 'website', readers: 5, points }).checklist.map(t => t.text)
  expect(list(p('pages', '5 pages (mobile friendly, SEO ready)'))).toEqual(['Pages: “5 pages (mobile friendly, SEO ready)”'])
  expect(list(p('pages', '3 pages: Home, Menu, Contact, all in Hindi'))).toEqual(['Home page', 'Menu page', 'Contact page'])
  // While the number is still open, the pages they did name are known.
  expect(list(p('stated-1', 'Core pages are Home, Menu, About and Contact', { kind: 'stated', title: 'Page list', category: 'deliverable' }))).toEqual(['Home page', 'Menu page', 'About page', 'Contact page'])
  expect(list(p('stated-2', 'a booking page and a gallery', { kind: 'stated', title: 'Booking page', category: 'deliverable' }))).toEqual(['Booking page: “a booking page and a gallery”'])
  expect(list(p('stated-0', 'Please note our domain is with GoDaddy', { kind: 'stated', title: 'Domain' }))).toEqual([])
})
test('many wishes never push the date and the pages out of the reply', () => {
  const open = (id: string): Point => ({ id, kind: 'decision', title: id, label: 'open', category: null, quote: null, span: null, answers: [], question: `Ask ${id}?`, trace: null })
  const wish = (i: number): Point => ({ ...open(`wish-${i}`), kind: 'stated', label: 'unclear', quote: `wish ${i}` })
  const ids = view(newSession('m', { mode: 'ai', scope: 'website', readers: 5, points: [...DECISIONS.map(d => open(d.id)), ...[1, 2, 3, 4, 5, 6].map(wish)] })).questions.map(q => q.id)
  expect(ids).toEqual(expect.arrayContaining(['deadline', 'pages']))
  expect(ids).toHaveLength(6)
})
test('an answer to the client’s question is sent once, not in every later reply', () => {
  const asks: Point = { id: 'asked-0', kind: 'stated', title: 'Can you do it under 15k?', label: 'unclear', category: null, quote: 'Can you do it under 15k?', span: null, answers: [], question: null, trace: null, asks: true }
  const pages: Point = { ...asks, id: 'pages', kind: 'decision', title: 'Pages', quote: '5 pages', label: 'confirmed', asks: undefined, value: '5', from: 'reply', does: 'answers' }
  const s = { ...newSession('m', { mode: 'ai', scope: 'website', readers: 5, points: [asks, { ...pages, label: 'open', quote: null, question: 'How many?' }] }), edits: { 'asked-0': 'Yes' } } as Session
  expect(view(s).reply).toContain('You asked')
  const next = { ...s, ...afterReply(s, [pages]) }
  expect(view(next).reply).not.toContain('You asked')
  expect(view(next).rows.find(r => r.id === 'asked-0')).toMatchObject({ state: 'yours', value: 'Yes' })
})
test('the checklist does not say the same thing twice', () => {
  const d = (title: string, quote: string, text?: string): Point => ({ id: `stated-${title}`, kind: 'stated', title, label: 'confirmed', category: 'feature', quote, span: null, answers: [], question: null, trace: null, ...(text && { text }) })
  const b = buildBrief({ mode: 'ai', scope: 'website', readers: 5, points: [d('WhatsApp button', 'a WhatsApp button'), d('Booking', 'x', 'booking: patients pick a branch and a time slot'), d('Blog', 'We want a blog for news')] })
  expect(b.checklist.map(t => t.text)).toEqual(['WhatsApp button', 'Booking: patients pick a branch and a time slot', 'Blog: “We want a blog for news”'])
})
test('a sentence that settles the date is not quoted back to ask what "finished" means', async () => {
  const whole = 'We need the website live by 15 March 2027'
  const r = await first(`${whole}.`, { deadline: [74, 'live by 15 March 2027'], finished_when: ['site_live', whole] }, {}, { finished_when: 'partly' })
  expect(r.points.find(p => p.id === 'finished_when')!.question).toBe('What has to be true for you to call this finished?')
})
