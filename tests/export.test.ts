import { describe, expect, test } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { briefToText, replyText, STYLES } from '@/lib/export'
import { newSession, view } from '@/lib/session'
import type { Point, Review } from '@/lib/types'

const questions = [{ id: 'pages', text: 'You wrote “5–10 page”. How many pages exactly, and which ones?' }, { id: 'payments', text: 'Do you need to take payments on the site?' }]

describe('replyText', () => {
  test.each(STYLES)('%s holds every question word for word, numbered', style => {
    const text = replyText(questions, style)
    questions.forEach((q, i) => expect(text).toContain(`${i + 1}. ${q.text}`))
    expect(text).toMatch(/^(Hi|Hello),/)
  })
  test('the three styles differ', () => expect(new Set(STYLES.map(s => replyText(questions, s))).size).toBe(3))
  test('one question is not called "a few"', () => STYLES.forEach(s => expect(replyText(questions.slice(1), s)).not.toMatch(/a few|details:/)))
  test('a later round thanks the client for the answers', () => expect(replyText(questions, 'friendly', 2)).toMatch(/^Hi, thanks for the answers\./))
  test('nothing left to ask', () => STYLES.forEach(s => expect(replyText([], s)).toMatch(/[Nn]o further questions about the points checked so far/)))
})

describe('briefToText', () => {
  const point = (id: string, label: Point['label'], quote: string | null, category: Point['category'] = null): Point =>
    ({ id, kind: 'decision', title: id, label, category, quote, span: null, answers: [], question: label === 'confirmed' ? null : 'Q?', trace: null })
  const review: Review = { mode: 'ai', scope: 'website', readers: 5, points: [
    point('Deadline', 'confirmed', 'by Friday'), point('Pages', 'open', null), point('Payments', 'assumed', null), point('Form', 'confirmed', 'a contact form', 'feature'),
  ] }
  test('lists every field, and writes "To be confirmed" for each unsettled one', () => {
    const text = briefToText(view(newSession('m', review)))
    for (const line of ['Deadline: by Friday', 'Pages: To be confirmed', 'Payments: To be confirmed']) expect(text).toContain(line)
    expect(text).toContain('[ ] Form: “a contact form”')
    expect(text).toContain('Q?')
  })
  test('includes what the user typed, marked as theirs', () => {
    const s = newSession('m', review)
    s.edits.Pages = 'Five, agreed by phone'
    s.tasks = { done: { Form: true }, text: { Form: 'Form' }, removed: [], added: [{ id: 'x', text: '  ', done: false }] }
    const text = briefToText(view(s))
    expect(text).toContain('Pages: Five, agreed by phone (added by us)')
    expect(text).toContain('[x] Form')
    expect(text).not.toMatch(/\[ \]\s*$/m)
  })
  test('buildBrief replies in the friendly style', () => {
    const b = buildBrief(review)
    expect(b.reply).toBe(replyText(b.questions, 'friendly'))
  })
})
