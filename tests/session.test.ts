import { describe, expect, test } from 'vitest'
import { TBC } from '@/lib/brief'
import { DECISIONS } from '@/lib/decisions'
import { newSession, view } from '@/lib/session'
import type { Label, Point, Review } from '@/lib/types'

const p = (id: string, label: Label, more: Partial<Point> = {}): Point => ({
  id, kind: 'decision', title: DECISIONS.find(d => d.id === id)?.title ?? id, label, category: null, quote: label === 'confirmed' || label === 'unclear' ? `q-${id}` : null,
  span: null, answers: [], question: label === 'confirmed' ? null : `Ask ${id}?`, trace: null, ...more,
})
const session = (points: Point[]) => newSession('the message', { mode: 'ai', scope: 'website', readers: 5, points } as Review)
const nine = DECISIONS.map(d => p(d.id, 'open'))
const asked = (s: ReturnType<typeof session>) => view(s).questions.map(q => q.id)

describe('view', () => {
  test('rows run confirmed, unclear, missing, and only unsettled rows are numbered', () => {
    const v = view(session([p('pages', 'open'), p('deadline', 'confirmed'), p('payments', 'assumed'), p('revisions', 'unclear')]))
    expect(v.rows.map(r => [r.id, r.state, r.number])).toEqual([
      ['deadline', 'confirmed', null], ['revisions', 'unclear', 1], ['pages', 'missing', 2], ['payments', 'missing', 3],
    ])
    expect([v.settled, v.rows.length]).toEqual([1, 4])
  })
  test('typing an answer settles the point as yours, not the client’s, and drops its question', () => {
    const s = session([p('pages', 'open'), p('payments', 'open')])
    s.edits.pages = 'Five pages'
    const v = view(s)
    expect(v.rows[0]).toMatchObject({ id: 'pages', state: 'yours', value: 'Five pages', number: 1 })
    expect(v.settled).toBe(1)
    expect(asked(s)).toEqual(['payments'])
    expect(v.reply).not.toContain('Ask pages?')
  })
  test('clearing a confirmed field makes it "To be confirmed" again', () => {
    const s = session([p('pages', 'confirmed')])
    s.edits.pages = '  '
    expect(view(s).rows[0].value).toBe(TBC)
  })
  test('when one question goes, the next most important one takes its place', () => {
    const s = session(nine)
    expect(asked(s)).toEqual(['deadline', 'pages', 'payments', 'text_by', 'photos_by', 'revisions'])
    s.skipped.push('pages')
    expect(asked(s)).toEqual(['deadline', 'payments', 'text_by', 'photos_by', 'revisions', 'finished_when'])
  })
  test('a pinned question gets in without going past six', () => {
    const s = session(nine)
    s.pinned.push('self_edit')
    expect(asked(s)).toEqual(['deadline', 'pages', 'payments', 'text_by', 'photos_by', 'self_edit'])
  })
  test('a hand-edited reply is kept as typed', () => {
    const s = session(nine)
    s.reply = 'My own words'
    expect(view(s).reply).toBe('My own words')
  })
  test('the checklist can be ticked, reworded and extended', () => {
    const s = session([p('enquiry_form', 'confirmed', { category: 'feature' })])
    expect(view(s).checklist).toHaveLength(1)
    s.tasks = { done: { enquiry_form: true }, text: { enquiry_form: 'Form with name and phone' }, removed: [], added: [{ id: 'mine-1', text: 'Map', done: false }] }
    expect(view(s).checklist[0]).toEqual({ id: 'enquiry_form', text: 'Form with name and phone', done: true })
  })
})
