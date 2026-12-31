import { describe, expect, test } from 'vitest'
import { DECISIONS } from '@/lib/decisions'

const allowed = (d: (typeof DECISIONS)[number]) => (d.answers === 'number' ? ['1', '5'] : d.answers)

describe('the nine decisions', () => {
  test('there are nine, each with its own id', () => {
    expect(DECISIONS).toHaveLength(9)
    expect(new Set(DECISIONS.map(d => d.id)).size).toBe(9)
  })

  test('array order is question priority, and the deadline comes first', () => {
    expect(DECISIONS.map(d => d.id)).toEqual([
      'deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions', 'finished_when', 'enquiry_form', 'self_edit',
    ])
  })

  test.each(DECISIONS)('$id: an assumed question names the guess and asks for a yes or no', d => {
    const asked = allowed(d).map(a => d.ask.assumed(a))
    asked.forEach(q => expect(q).toMatch(/\. Is that right\?$/))
    expect(new Set(asked).size).toBe(asked.length)
    if (d.answers === 'number') expect(d.ask.assumed('5')).toContain('5')
    expect(asked.join()).not.toMatch(/_|undefined/)
  })

  test.each(DECISIONS)('$id: an unclear question quotes the client', d => {
    expect(d.ask.unclear('5–10 page website')).toContain('“5–10 page website”')
    expect(d.ask.unclear('x')).toMatch(/\?$/)
  })

  test('one page is singular', () => {
    expect(DECISIONS[1].ask.assumed('1')).toContain('1 page.')
    expect(DECISIONS[5].ask.assumed('1')).toContain('1 round of changes')
    expect(DECISIONS[0].show('1')).toBe('1 day')
  })
})
