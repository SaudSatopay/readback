/** The teammates' audit of 31 December, part A: what leaves the app must never carry a guess or a promise. */
import { describe, expect, test } from 'vitest'
import { buildBrief, openQuestions, pickSix } from '@/lib/brief'
import { DECISIONS, decision } from '@/lib/decisions'
import { replyText, STYLES } from '@/lib/export'
import { labelDecision } from '@/lib/label'
import { decisionPoint } from '@/lib/points'
import { newSession, view } from '@/lib/session'
import type { DecisionId, Point, ReaderId, Reading, Review } from '@/lib/types'
import { headline } from '@/lib/words'

const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
const readings = (id: DecisionId, answers: string[], quote: string | null = null): Reading[] => answers.map((answer, i) => ({ reader: READERS[i], decision: id, answer, quote }))
const guess = (id: DecisionId, answers: string[]) => {
  const r = readings(id, answers), l = labelDecision(r, 'Build a modern website quickly.', 'failed')
  return decisionPoint(decision(id)!, r, l, 'failed', 0)
}
const same = (d: (typeof DECISIONS)[number], a: string) => Array(5).fill(a) as string[]
const choices = (d: (typeof DECISIONS)[number]) => (d.answers === 'number' ? ['5', '7'] : d.answers)

describe('A1: a guess never reaches the client', () => {
  test.each(DECISIONS)('$id: equal guesses and split guesses ask the same neutral question', d => {
    const [a, b] = choices(d)
    const texts = [same(d, a), same(d, b), [a, a, a, a, b], [a, b, a, b, a]].map(x => guess(d.id, x).question)
    expect(new Set(texts).size).toBe(1)
    expect(texts[0]).toMatch(/\?$/)
    expect(texts[0]).not.toMatch(/is that right|\d|would|you will|you need someone/i)
  })
  test('the reader’s assumption is still shown to the user, and the label still tells the two apart', () => {
    const agreed = guess('pages', same(DECISIONS[1], '5')), split = guess('pages', ['5', '5', '5', '5', '7'])
    expect([agreed.label, split.label]).toEqual(['assumed', 'open'])
    const row = (p: Point) => view(newSession('Build a modern website quickly.', { mode: 'ai', scope: 'website', readers: 5, points: [p] })).rows[0]
    expect(headline(row(agreed))).toContain('All five AI readers assumed 5 pages')
    expect(headline(row(split))).toContain('4 assumed 5 pages, 1 assumed 7 pages')
  })
  test('ambiguous words are still quoted back', () => {
    expect(decision('deadline')!.ask.unclear('quickly')).toBe('You wrote “quickly”. What date do you need this by?')
  })
})

const openPoint = (i: number): Point => ({ id: `stated-${i}`, kind: 'stated', title: `Detail ${i}`, label: 'unclear', category: null, quote: `q${i}`, span: null, answers: [], question: `Question ${i}?`, trace: null })
const withOpen = (n: number): Review => ({ mode: 'ai', scope: 'website', readers: 5, points: Array.from({ length: n }, (_, i) => openPoint(i)) })

describe('A2 and D3: no promises, and never "everything is covered"', () => {
  test.each([0, 1, 5, 6, 7, 10, 14])('%i open questions, in every tone and round', n => {
    for (const style of STYLES) for (const round of [1, 2, 3]) {
      const text = replyText(pickSix(openQuestions(withOpen(n).points)), style, round)
      expect(text).not.toMatch(/exact quote|you.ll get|guarantee|covers everything|no questions\b(?! about)|unlimited|for free/i)
      expect(text.match(/^\d\. /gm)?.length ?? 0).toBe(Math.min(n, 6))
      if (!n) expect(text).toMatch(/points checked so far/)
    }
  })
  test('the questions that did not fit come back in the next round', () => {
    const first = pickSix(openQuestions(withOpen(8).points)).map(q => q.id)
    const next = { ...withOpen(8), points: withOpen(8).points.map(p => (first.includes(p.id) ? { ...p, label: 'confirmed' as const, question: null } : p)) }
    expect(buildBrief(next).questions.map(q => q.id)).toEqual(['stated-6', 'stated-7'])
  })
  test('pinned questions keep their place among the six', () => {
    expect(pickSix(openQuestions(withOpen(10).points), ['stated-9']).map(q => q.id)).toContain('stated-9')
  })
})
