/** Clients write what they want as a list. The reader stops at twelve and may skip some, so code reads the list as well. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { DECISIONS } from '@/lib/decisions'
import { listed } from '@/lib/listed'
import type { Review, Verdict } from '@/lib/types'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', () => ({ checkQuotes }))
const { runReview } = await import('@/lib/review')
const first = async (message: string, items: object[] = [], said: Record<string, [string | number, string]> = {}, verdict: Verdict = 'settles'): Promise<Review> => {
  const plan = Object.fromEntries(DECISIONS.map(d => [d.id, { answer: said[d.id]?.[0] ?? (d.answers === 'number' ? 5 : d.answers[0]), quote: said[d.id]?.[1] ?? null }]))
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items, wishes: [], asked: [] } : plan))
  checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, verdict])))
  return runReview(message, () => {})
}
const quotes = (m: string) => listed(m, []).map(f => f.quote)
beforeEach(() => { callClaude.mockReset(); checkQuotes.mockReset() })

const SHOP = 'We need a WordPress website for our bakery.\n\nFeatures:\n- WhatsApp button\n- Instagram feed on the home page\n* Booking calendar with reminders for staff\n\nThanks, Asha'

describe('which lines count', () => {
  test('bullets, stars and numbers under a heading that asks for something', () => {
    expect(quotes(SHOP)).toEqual(['WhatsApp button', 'Instagram feed on the home page', 'Booking calendar with reminders for staff'])
    expect(quotes('Site for a gym\n**Key Features & Functionality:**\n1. Class timetable.\n2) Trainer profiles;')).toEqual(['Class timetable', 'Trainer profiles'])
    expect(quotes('Please handle the complete setup, including:\n\n• Shipping rules\n• Tax settings')).toEqual(['Shipping rules', 'Tax settings'])
  })
  test.each([
    ['a list about the applicant', 'Ideal skills and experience:\n- Laravel\n- Good English'],
    ['a list about the client', 'About us:\n- Family bakery\n- Open since 1990'],
    ['something for later', 'Nice to have features:\n- A blog\nFuture features:\n- An app'],
    ['what they do not want', 'Features we don’t need:\n- A blog'],
    ['no heading at all', '- Call me on Monday\n- Then we talk'],
    ['a list that names pages', 'Pages:\n- Home\n- About'],
    ['what the client sells', 'The website should present our services, including:\n- Guarding\n- Alarms'],
    ['a list inside a list', 'Features:\n- Booking forms for:\n  - Dog size\n  - Preferred date'],
    ['when the job is done', 'Acceptance criteria:\n- All pages load fast'],
  ])('not: %s', (_, m) => expect(quotes(`We need a website.\n${m}`)).toEqual([]))
  test('a doubt, a refusal or a question inside the list is left to the usual reading', () => {
    expect(quotes('Features:\n- Maybe a blog\n- No pop-ups\n- Do we need a chat?\n- Gift cards')).toEqual(['Gift cards'])
  })
  test('the list ends with the first line of normal text', () => {
    expect(quotes('Features:\n- Gift cards\nWe open in May.\n- Call me')).toEqual(['Gift cards'])
  })
})

describe('in the brief', () => {
  test('a feature that the reader skipped gets its own line and a task, with a short name', async () => {
    const r = await first(SHOP, [{ category: 'feature', text: 'WhatsApp button', quote: 'WhatsApp button' }])
    const own = r.points.filter(p => p.kind === 'stated').map(p => [p.title, p.quote, p.label])
    expect(own).toEqual([
      ['WhatsApp button', 'WhatsApp button', 'confirmed'], ['Instagram feed', 'Instagram feed on the home page', 'confirmed'], ['Booking calendar', 'Booking calendar with reminders for staff', 'confirmed'],
    ])
    expect(buildBrief(r).checklist.map(t => t.text)).toEqual(['WhatsApp button', 'Instagram feed on the home page', 'Booking calendar with reminders for staff'])
  })
  test('the check sees the heading, or a bullet alone could mean anything', async () => {
    await first(SHOP)
    expect(checkQuotes.mock.calls[0][0].find((i: { quote: string }) => i.quote === 'WhatsApp button').sentence).toBe('Features: WhatsApp button')
  })
  test('an item that the check doubts is left out, so a list never adds a question', async () => {
    const r = await first('We need a website.\nFeatures:\n- User-friendly interface', [], {}, 'partly')
    expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test.each([
    ['Click-to-call phone button', 'Click-to-call phone button'], ['The landing page should include a contact map', 'contact map'], ['Search / filter function so staff can find items', 'Search / filter function'], ['Provider operations: onboarding and rates', 'Provider operations'],
  ])('a short name for "%s"', (quote, name) => expect(listed(`Features:\n- ${quote}`, []).map(f => f.name)).toEqual([name]))
  test('it passes the same check, and nothing is confirmed without it', async () => {
    const r = await first(SHOP, [], {}, 'failed')
    expect(checkQuotes.mock.calls[0][0].map((i: { quote: string }) => i.quote)).toContain('WhatsApp button')
    expect(r.points.filter(p => p.label === 'confirmed')).toEqual([])
  })
  test('what one of the ten decisions covers is not said twice', async () => {
    const r = await first('We need a website.\nFeatures:\n- Contact form\n- Gift cards', [], { enquiry_form: ['yes', 'Contact form'] })
    expect(r.points.filter(p => p.kind === 'stated').map(p => p.title)).toEqual(['Gift cards'])
  })
  test('a very long list stops at twenty lines', async () => {
    const many = Array.from({ length: 50 }, (_, i) => `- Module ${String.fromCharCode(65 + (i % 26))}${i} report`).join('\n')
    expect((await first(`We need a web app.\nFeatures:\n${many}`)).points.filter(p => p.kind === 'stated')).toHaveLength(20)
  })
})
