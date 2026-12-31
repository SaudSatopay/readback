/** Problems found in the first real AI run on 31 December. */
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DECISIONS } from '@/lib/decisions'

const callClaude = vi.fn(), checkQuotes = vi.fn()
vi.mock('@/lib/ai/client', async original => ({ ...(await original<typeof import('@/lib/ai/client')>()), callClaude }))
vi.mock('@/lib/ai/check', async () => ({ checkQuotes, checkReply: (await import('./judge')).viaQuotes(checkQuotes) }))
const { readAll } = await import('@/lib/ai/readers')
const { runReview } = await import('@/lib/review')

type Plan = Record<string, { answer: string | number; quote: string | null }>
const plan = (some: Plan = {}): Plan => ({ ...Object.fromEntries(DECISIONS.map(d => [d.id, { answer: d.answers === 'number' ? 5 : d.answers[1], quote: null }])), ...some })
let items: object[] = []
const review = async (message: string, some: Plan = {}, stated: object[] = []) => {
  items = stated
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items } : plan(some)))
  return runReview(message, () => {})
}
beforeEach(() => {
  callClaude.mockReset()
  checkQuotes.mockReset().mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'settles'])))
})

test('a zero means the reader had no guess, so we never show it as one', async () => {
  callClaude.mockResolvedValue(plan({ pages: { answer: 0, quote: null }, revisions: { answer: 0, quote: 'no changes needed' } }))
  const got = await readAll('m', () => {})
  expect(got.filter(r => r.decision === 'pages')).toEqual([])
  expect(got.filter(r => r.decision === 'revisions').map(r => r.answer)).toEqual(['0', '0', '0', '0', '0'])
  const r = await review('Build a modern website quickly', { pages: { answer: 0, quote: null } })
  expect(r.points.find(p => p.id === 'pages')).toMatchObject({ label: 'open', question: 'Which pages do you need, and how many in total?' })
})

describe('vague or unclear words are never confirmed inside a longer quote', () => {
  test('the official example confirms nothing', async () => {
    const m = 'Build a modern website quickly'
    const r = await review(m, {}, [{ category: 'deliverable', text: 'Modern website', quote: m }])
    expect(r.points.filter(p => p.label === 'confirmed')).toEqual([])
  })
  test('a quote that only repeats an unclear point is left out', async () => {
    const m = 'I need a simple 5–10 page website for my bakery. Make it modern and easy to update.'
    checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, i.id === 'self_edit' ? 'partly' : 'settles'])))
    const r = await review(m, { pages: { answer: 5, quote: 'a simple 5–10 page website' }, self_edit: { answer: 'yes', quote: 'easy to update' } }, [
      { category: 'deliverable', text: 'Bakery website', quote: 'I need a simple 5–10 page website for my bakery' }, { category: 'constraint', text: 'Modern', quote: 'Make it modern and easy to update' },
    ])
    expect(r.points.filter(p => p.kind === 'stated')).toEqual([])
  })
  test('a real feature with a vague word stays, as Unclear', async () => {
    const [booking] = (await review('We need a website with a modern booking system.', {}, [{ category: 'feature', text: 'Booking system', quote: 'a modern booking system' }])).points.filter(p => p.kind === 'stated')
    expect(booking).toMatchObject({ title: 'Booking system', label: 'unclear' })
  })
  test('a clear feature is still confirmed', async () => {
    const [blog] = (await review('We need a website with a blog.', {}, [{ category: 'feature', text: 'Blog', quote: 'a blog' }])).points.filter(p => p.kind === 'stated')
    expect(blog.label).toBe('confirmed')
  })
})

test('the checker is asked only what the words can answer', async () => {
  await review('We need a website. I will send the photos.', { photos_by: { answer: 'client', quote: 'I will send the photos' } })
  const item = checkQuotes.mock.calls[0][0].find((i: { id: string }) => i.id === 'photos_by')
  expect(item.question).not.toMatch(/logo/i)
})

describe('a point the client touches is Unclear, never Missing', () => {
  test('a range nobody quoted is still found', async () => {
    const r = await review('I need a simple 5–10 page website for my bakery.')
    expect(r.points.find(p => p.id === 'pages')).toMatchObject({ label: 'unclear', quote: '5–10 page' })
  })
  test('a date for something else does not count', async () => {
    const r = await review('We need a website. Please send your quote by Monday.')
    expect(r.points.find(p => p.id === 'deadline')!.label).toBe('assumed')
  })
})

test('the checker may use the sentence to complete the meaning, and gets the fullest quote', async () => {
  const m = 'We need a website. We open on 20 January, so it should be live by then.'
  let i = 0
  callClaude.mockImplementation(async ({ system }: { system: string }) => (system.startsWith('You list') ? { scope: 'website', items: [] }
    : plan({ deadline: { answer: 20, quote: ['We open on 20 January', 'We open on 20 January, so it should be live by then', '20 January', 'live by then', 'We open on 20 January'][i++ % 5] } })))
  await runReview(m, () => {})
  expect(checkQuotes.mock.calls[0][0][0]).toMatchObject({ id: 'deadline', sentence: 'We open on 20 January, so it should be live by then.', quote: 'We open on 20 January, so it should be live by then' })
})

test('a neutral heading is allowed, an invented word is not', async () => {
  const m = 'We need a website. Core pages are Home, Menu and Contact.'
  const title = async (text: string) => (await review(m, {}, [{ category: 'deliverable', text, quote: 'Home, Menu and Contact' }])).points.find(p => p.kind === 'stated')!.title
  expect(await title('Page list')).toBe('Page list')
  expect(await title('Premium pages')).toBe('Home, Menu and Contact')
})

describe('quotes are the right size', () => {
  test('an unclear point quotes only the unclear words', async () => {
    const m = 'I need a simple 5–10 page website for my bakery. Build it quickly please.'
    checkQuotes.mockImplementation(async (list: { id: string }[]) => Object.fromEntries(list.map(i => [i.id, 'partly'])))
    const r = await review(m, { pages: { answer: 7, quote: 'I need a simple 5–10 page website for my bakery' }, deadline: { answer: 14, quote: 'Build it quickly please.' } })
    expect(r.points.find(p => p.id === 'pages')!.quote).toBe('5–10 page')
    expect(r.points.find(p => p.id === 'deadline')).toMatchObject({ quote: 'quickly', question: 'You wrote “quickly”. What date do you need this by?' })
    expect(r.points.filter(p => p.kind === 'vague').map(p => p.quote)).toEqual(['simple'])
  })
  test('no stray full stop at the end', async () => {
    const r = await review('We need a website. I will send the photos.', { photos_by: { answer: 'client', quote: 'I will send the photos.' } })
    expect(r.points.find(p => p.id === 'photos_by')!.quote).toBe('I will send the photos')
  })
  test('what "finished" means is quoted in full', async () => {
    const m = 'We need a website. We call it finished when it is live and our manager has approved it.'
    const r = await review(m, { finished_when: { answer: 'client_approves', quote: 'our manager has approved it' } })
    expect(r.points.find(p => p.id === 'finished_when')!.quote).toBe('We call it finished when it is live and our manager has approved it')
  })
  test('a quote that ends its sentence does not run into the next one', async () => {
    const m = 'We need a website. It should be live by then. Make it modern.'
    const r = await review(m, { finished_when: { answer: 'site_live', quote: 'it should be live by then.' } })
    expect(r.points.find(p => p.id === 'finished_when')!.quote).toBe('It should be live by then')
  })
})
