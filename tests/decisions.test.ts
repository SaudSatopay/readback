import { describe, expect, test } from 'vitest'
import { DECISIONS } from '@/lib/decisions'

const allowed = (d: (typeof DECISIONS)[number]) => (d.answers === 'number' ? ['1', '5'] : d.answers)

describe('the ten decisions', () => {
  test('there are ten, each with its own id', () => {
    expect(DECISIONS).toHaveLength(10)
    expect(new Set(DECISIONS.map(d => d.id)).size).toBe(10)
  })

  test('array order is question priority, and the deadline comes first', () => {
    expect(DECISIONS.map(d => d.id)).toEqual([
      'deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions', 'finished_when', 'enquiry_form', 'self_edit', 'logo',
    ])
  })

  test.each(DECISIONS)('$id: a reader’s answer never shows up in a question for the client', d => {
    for (const q of [d.ask.open, d.ask.unclear('x')]) {
      expect(q).toMatch(/\?$/)
      expect(q).not.toMatch(/_|undefined|is that right|\d/i)
    }
    allowed(d).forEach(a => expect(d.show(a)).not.toMatch(/_|undefined/))
  })

  test.each(DECISIONS)('$id: an unclear question quotes the client', d => {
    expect(d.ask.unclear('5–10 page website')).toContain('“5–10 page website”')
    expect(d.ask.unclear('x')).toMatch(/\?$/)
  })

  test('one page is singular', () => {
    expect(DECISIONS[1].show('1')).toBe('1 page')
    expect(DECISIONS[5].show('1')).toBe('1 round')
    expect(DECISIONS[0].show('1')).toBe('1 day')
  })
})
