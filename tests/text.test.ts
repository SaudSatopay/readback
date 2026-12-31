import { describe, expect, test } from 'vitest'
import { mask } from '@/lib/mask'
import { findQuote } from '@/lib/match'
import { findVague } from '@/lib/vague'

describe('mask', () => {
  const m = 'Mail me at a.b@shop.in or +91 98765 43210. See https://x.com/y. 5-10 pages, budget ₹50,000.'

  test('hides emails, phones and links without moving any other character', () => {
    expect(mask(m)).toHaveLength(m.length)
    expect(mask(m)).not.toMatch(/shop\.in|98765|x\.com/)
    expect(mask(m).indexOf('5-10 pages')).toBe(m.indexOf('5-10 pages'))
  })

  test('leaves page ranges and prices alone', () => {
    expect(mask(m)).toContain('5-10 pages, budget ₹50,000')
    for (const t of ['Budget 10000-20000 INR', 'Budget 60000 - 80000', 'on 01-01-2027 10:00', '₹1,00,000 to ₹2,00,000'])
      expect(mask(t)).toBe(t)
  })

  test.each([
    '9876543210', '98765-43210', '(022) 2345 6789', '+1 (555) 123-4567', 'wa.me/919876543210', 'www.crumb.in', 'instagram.com/crumbco', 'a@b.co',
  ])('hides %s', t => {
    const out = mask(`Call ${t} now`)
    expect(out).toHaveLength(`Call ${t} now`.length)
    expect(out).toContain('•')
    expect(out).not.toContain(t)
    expect(out.startsWith('Call ')).toBe(true)
    expect(out.endsWith(' now')).toBe(true)
  })

  test('masking twice changes nothing more', () => expect(mask(mask(m))).toBe(mask(m)))
})

describe('findQuote', () => {
  test('ignores case, spacing, line breaks and curly quotes, and returns original offsets', () => {
    expect(findQuote('I need “five” pages\n by  Friday', '"five" pages by friday')).toEqual({ start: 7, end: 31 })
  })
  test('treats every dash the same', () => {
    expect(findQuote('a 5–10 page site', '5-10 page')).toEqual({ start: 2, end: 11 })
  })
  test('returns null when the words are not there', () => {
    expect(findQuote('I need five pages', 'six pages')).toBeNull()
    expect(findQuote('I need five pages', '')).toBeNull()
    expect(findQuote('I need five pages', ' … ')).toBeNull()
  })
  test('matches whole words only', () => {
    expect(findQuote('I know this now', 'no')).toBeNull()
    expect(findQuote('I know this now, no payments', 'no')).toEqual({ start: 17, end: 19 })
  })
  test('forgives a full stop or quote marks the reader added', () => {
    expect(findQuote('deliver by Friday please', '"by Friday."')).toEqual({ start: 8, end: 17 })
  })
})

describe('findVague', () => {
  test('finds vague words in order, with the original spelling', () => {
    expect(findVague('A Modern, simple site ASAP').map(v => v.word)).toEqual(['Modern', 'simple', 'ASAP'])
  })
  test('matches whole words only', () => {
    expect(findVague('We sell modernist prints')).toEqual([])
    expect(findVague('breakfast, sooner')).toEqual([])
  })
  test('finds other words of taste too, because two people picture two things', () => {
    expect(findVague('Make it classy, elegant and eye-catching').map(v => v.word)).toEqual(['classy', 'elegant', 'eye-catching'])
    expect(findVague('a sleek, stylish and intuitive design').map(v => v.word)).toEqual(['sleek', 'stylish', 'intuitive'])
    expect(findVague('We sell fresh bread and run a creative agency')).toEqual([])
  })
  test('ignores phrases that mean something else', () => {
    expect(findVague('a fast loading site. Quick question. Have a nice day')).toEqual([])
    expect(findVague('a nice site, fast')).toHaveLength(2)
  })
  test('separates words about time from words about the look', () => {
    expect(findVague('modern, quickly').map(v => v.about)).toEqual(['look', 'time'])
  })
  test('reads two-word terms with a space or a hyphen', () => {
    expect(findVague('high-quality and user friendly').map(v => v.word)).toEqual(['high-quality', 'user friendly'])
  })
})

test('a whole pasted email: contacts are hidden and the first paragraph still matches', () => {
  const email = [
    'Hi, we need a 6 page website for our clinic', 'by 15 February.', '', 'Regards,', 'Asha', '+91 98200 11111 | asha@clinic.in', '',
    '> On Mon, 28 Dec 2026, Ravi <ravi@studio.in> wrote:', '> Thanks for calling. What do you need?',
  ].join('\n')
  const safe = mask(email)
  expect(safe).not.toMatch(/98200|asha@|ravi@/)
  const at = findQuote(safe, 'a 6 page website for our clinic by 15 February')!
  expect(email.slice(at.start, at.end)).toBe('a 6 page website for our clinic\nby 15 February')
})
