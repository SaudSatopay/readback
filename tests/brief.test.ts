import { describe, expect, test } from 'vitest'
import { buildBrief, TBC } from '@/lib/brief'
import { DECISIONS } from '@/lib/decisions'
import type { Label, Point, Review } from '@/lib/types'

const point = (id: string, label: Label, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: DECISIONS.find(d => d.id === id)?.title ?? id, label, category: null,
  quote: null, span: null, answers: [], question: label === 'confirmed' ? null : `Ask ${id}?`, trace: null, ...more,
})
const review = (points: Point[]): Review => ({ mode: 'ai', scope: 'website', readers: 5, points })
const vague = (word: string, i: number): Point => point(`vague-${i}`, 'unclear', { kind: 'vague', title: word, quote: word, question: null })

describe('buildBrief', () => {
  test('a confirmed field shows the client’s words, not a reader’s number', () => {
    const b = buildBrief(review([point('deadline', 'confirmed', { quote: 'by Friday', answers: [{ reader: 'shop', answer: '3' }] })]))
    expect(b.fields).toEqual([{ id: 'deadline', title: 'Deadline', value: 'by Friday' }])
  })

  test('every other field reads exactly "To be confirmed"', () => {
    const b = buildBrief(review([point('pages', 'unclear', { quote: '5–10 page' }), point('payments', 'assumed'), point('revisions', 'open')]))
    expect(b.fields.map(f => f.value)).toEqual([TBC, TBC, TBC])
    expect(TBC).toBe('To be confirmed')
  })

  test('the checklist holds only confirmed deliverables and features', () => {
    const b = buildBrief(review([
      point('enquiry_form', 'confirmed', { category: 'feature', quote: 'contact form' }),
      point('s1', 'confirmed', { kind: 'stated', title: 'Logo', category: 'deliverable', quote: 'a logo' }),
      point('s2', 'unclear', { kind: 'stated', title: 'Booking', category: 'feature', quote: 'maybe booking' }),
      point('s3', 'confirmed', { kind: 'stated', title: 'Budget', category: 'constraint', quote: '₹40,000' }),
      point('payments', 'open', { category: 'feature' }),
    ]))
    expect(b.checklist).toEqual([
      { id: 'enquiry_form', text: 'Contact form: “contact form”', done: false },
      { id: 's1', text: 'Logo: “a logo”', done: false },
    ])
  })

  test('asks at most six questions, in priority order', () => {
    const b = buildBrief(review(DECISIONS.map(d => point(d.id, 'open'))))
    expect(b.questions.map(q => q.id)).toEqual(['deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions'])
  })

  test('all vague words share one question, last, with a place kept for it', () => {
    const b = buildBrief(review([...DECISIONS.map(d => point(d.id, 'open')), vague('modern', 0), vague('simple', 1), vague('Modern', 2)]))
    expect(b.questions).toHaveLength(6)
    expect(b.questions[5]).toEqual({ id: 'look', text: 'You said “modern” and “simple”. Can you share one or two sites you like?' })
    expect(b.fields.at(-1)).toEqual({ id: 'look', title: 'Look and feel', value: TBC })
  })

  test('the reply greets without guessing a name and holds every question', () => {
    const b = buildBrief(review([point('pages', 'open'), point('payments', 'assumed')]))
    expect(b.reply).toMatch(/^Hi,/)
    b.questions.forEach(q => expect(b.reply).toContain(q.text))
  })

  test('with nothing to ask, the reply says so', () => {
    const b = buildBrief(review([point('deadline', 'confirmed', { quote: 'by Friday' })]))
    expect(b.questions).toEqual([])
    expect(b.reply).toBe('Hi, thanks for this. Your message covers everything we need, so we have no questions.')
  })
})
