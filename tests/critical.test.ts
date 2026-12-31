/** Cases from an independent review on 31 December. Each one gave a wrong "Confirmed" or leaked a contact detail. */
import { describe, expect, test } from 'vitest'
import { isRange, labelDecision } from '@/lib/label'
import { mask } from '@/lib/mask'
import { mergeReply } from '@/lib/merge'
import { ownWords } from '@/lib/quoted'
import { rulesOnly } from '@/lib/rules-only'
import type { Label, Point, Review } from '@/lib/types'

const confirmed = (m: string) => rulesOnly(m).points.filter(p => p.label === 'confirmed').map(p => p.id)

describe('contact details are hidden wherever they appear', () => {
  test.each([
    ['Call me on 98765 43210, thanks', '43210'], ['Asha Rao, +91 98200 11111, asha@clinic.in', '11111'], ['Mob.9876543210', '9876543210'],
    ['Ph:9876543210;', '9876543210'], ['06-12-34-56-78', '56-78'], ['WhatsApp 098765-43210.', '43210'], ['pay to asha.rao@okhdfcbank', 'okhdfc'],
  ])('%s', (text, secret) => {
    expect(mask(text)).not.toContain(secret)
    expect(mask(text)).toHaveLength(text.length)
  })
  test.each(['budget ₹12500-17999', 'on 2027-01-15 10:00', 'built with Node.js/React', '1,25,000, or less', 'between 10,000, 20,000 and 30,000'])(
    'leaves %s alone', text => expect(mask(text)).toBe(text))
})

describe('only the client’s own words count', () => {
  const email = 'Sounds good, go ahead with the website.\n\nOn Mon, 28 Dec 2026, Ravi wrote:\n> We can build you 5 pages by Friday\n> for the price we discussed.'
  test('older quoted text is blanked without moving anything', () => {
    const own = ownWords(email)
    expect(own).toHaveLength(email.length)
    expect(own.startsWith('Sounds good, go ahead with the website.')).toBe(true)
    expect(own).not.toMatch(/5 pages|Friday/)
  })
  test.each([
    'ok\n-----Original Message-----\nFrom: Ravi\n5 pages by Friday', 'ok\nFrom: Ravi <r@x.in>\nSent: Monday\nTo: Asha\nSubject: Site\n\n5 pages by Friday',
    '> 2. We would plan 5 pages by Friday. Is that right?\nnot sure yet',
  ])('forwarded and quoted forms: %#', text => expect(ownWords(text)).not.toContain('5 pages'))
  test('a client who starts a line with "From" or uses > in a sentence keeps their words', () => {
    for (const t of ['From: 10 January we are open, so 5 pages please', 'Home > Menu > Contact, 5 pages']) expect(ownWords(t)).toBe(t)
  })
  test('backup mode confirms nothing from quoted text', () => expect(confirmed(email)).toEqual([]))
})

describe('backup mode confirms only a clear statement about this job', () => {
  test.each([
    'Please send me your quote by Monday', 'I will send you the photos by Friday', 'We do not need it by Friday', "We don't need the site by Friday", 'ideally by Friday but later is OK',
    'We need the site by Friday or Monday', 'Our current site has 12 pages', 'We need between 5 and 10 pages', 'We need 5/6 pages', 'We need a maximum of 5 pages', 'We need more than 5 pages',
    'We need approximately 5 pages', 'We need maybe 5 pages', 'We need 5 pages or more', 'We need 5 pages minimum', 'We need 5 pages, maybe 6', 'Eat the bread within 3 days', 'Can you call by Monday?',
    'Hopefully the website is live by Friday', 'Competitors have 9 pages on their website',
  ])('%s', m => expect(confirmed(m)).toEqual([]))
  test.each([
    ['We need a website with 6 pages, live by 20 January.', ['deadline', 'pages']], ['I need a 5 page site', ['pages']], ['The site must be ready within 3 weeks', ['deadline']],
    ['Exactly 6 pages please. All six pages go live on our domain.', ['pages']], ['Done by Friday please', ['deadline']],
  ])('%s', (m, ids) => expect(confirmed(m)).toEqual(ids))
})

test.each(['between 5 and 10 pages', '5/6 pages', '5 pages or more', '5 pages minimum', 'maybe 5 pages', '5 pages, maybe 6', '5 pages at least'])(
  'isRange: %s', q => expect(isRange('pages', q)).toBe(true))

describe('a reply that changes the answer', () => {
  const p = (label: Label, more: Partial<Point>): Point =>
    ({ id: 'pages', kind: 'decision', title: 'Pages', label, category: null, quote: null, span: null, answers: [], question: null, trace: null, ...more })
  const merge = (old: Point, now: Point) => mergeReply({ mode: 'ai', scope: 'website', readers: 5, points: [old] } as Review, [now]).points[0]
  test('a vaguer second answer makes the point unclear', () => {
    const old = p('confirmed', { quote: '6 pages', answers: [{ reader: 'shop', answer: '6' }] })
    expect(merge(old, p('unclear', { quote: '6 to 8 pages', value: '6', from: 'reply' }))).toMatchObject({ label: 'unclear', quote: '6 to 8 pages' })
  })
  test('one day earlier is a different deadline', () => {
    const old = p('confirmed', { id: 'deadline', quote: 'by Friday', answers: [{ reader: 'shop', answer: '2' }] })
    expect(merge(old, p('confirmed', { id: 'deadline', quote: 'we need it Thursday instead', value: '1', from: 'reply' }))).toMatchObject({ label: 'unclear' })
  })
  test('the same day in other words stays confirmed', () => {
    const old = p('confirmed', { id: 'deadline', quote: 'by Friday', answers: [{ reader: 'shop', answer: '2' }] })
    expect(merge(old, p('confirmed', { id: 'deadline', quote: 'Friday is still right', value: '1', from: 'reply' }))).toBe(old)
  })
})

test('a client who mentions two dates never gets a confirmed one, even when all five readers pick the first', () => {
  const m = 'We need the website by Friday. Actually no rush, next month is fine.'
  const readings = (['freelancer', 'studio', 'shop', 'budget', 'agency'] as const).map(reader => ({ reader, decision: 'deadline' as const, answer: '2', quote: 'by Friday' }))
  expect(labelDecision(readings, m, 'settles')).toMatchObject({ label: 'unclear', quote: 'by Friday' })
})
