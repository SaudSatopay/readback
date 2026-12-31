import { buildBrief, openQuestions, pickSix, TBC, type Question, type Task } from './brief'
import { replyText, type Style } from './export'
import type { DecisionId, Point, Review } from './types'

/** Everything the user has done with one review. Kept in this browser tab only. */
export interface Session {
  message: string
  review: Review
  /** What the user typed into a field, by row id. */
  edits: Record<string, string>
  /** Null until the user changes the checklist. */
  checklist: Task[] | null
  skipped: string[]
  pinned: string[]
  /** Null until the user edits the reply by hand. */
  reply: string | null
  style: Style
  round: number
  guess: Partial<Record<DecisionId, string>>
}

/** `yours` means the user typed the answer. The client still hasn't said it. */
export type RowState = 'confirmed' | 'unclear' | 'missing' | 'yours'

export interface Row {
  id: string; title: string; value: string; state: RowState
  /** The marker number. Null for rows the client settled. */
  number: number | null
  point: Point | null
  quote: string | null
  question: string | null
  asked: boolean
}

export interface View { rows: Row[]; settled: number; checklist: Task[]; questions: Question[]; reply: string }

export const newSession = (message: string, review: Review, guess: Session['guess'] = {}): Session => ({
  message, review, edits: {}, checklist: null, skipped: [], pinned: [], reply: null, style: 'friendly', round: 1, guess,
})

const ORDER = { confirmed: 0, unclear: 1, missing: 2 }

/** Works out what the screen shows. Pure, so the same session always gives the same brief. */
export function view(s: Session): View {
  const brief = buildBrief(s.review)
  const typed = (id: string) => s.edits[id]?.trim()
  const questions = pickSix(openQuestions(s.review.points).filter(q => !typed(q.id) && !s.skipped.includes(q.id)), s.pinned)
  const texts = new Map(openQuestions(s.review.points).map(q => [q.id, q.text]))

  let number = 0
  const rows = brief.fields.map(f => {
    const point = s.review.points.find(p => p.id === f.id) ?? null
    const words = [...new Set(s.review.points.filter(p => p.kind === 'vague' && p.category !== 'date').map(p => p.quote!))]
    const base: keyof typeof ORDER = !point ? 'unclear' : point.label === 'confirmed' || point.label === 'unclear' ? point.label : 'missing'
    return { f, point, base, quote: point ? point.quote : words.join(', ') }
  })
    .sort((a, b) => ORDER[a.base] - ORDER[b.base])
    .map(({ f, point, base, quote }): Row => {
      const edit = typed(f.id)
      const value = f.id in s.edits ? edit || TBC : f.value
      const state: RowState = edit && edit !== f.value ? 'yours' : base === 'confirmed' && value === TBC ? 'missing' : base
      return {
        id: f.id, title: f.title, value, state, number: base === 'confirmed' ? null : ++number, point, quote,
        question: texts.get(f.id) ?? null, asked: questions.some(q => q.id === f.id),
      }
    })

  return {
    rows,
    settled: rows.filter(r => r.state === 'confirmed' || r.state === 'yours').length,
    checklist: s.checklist ?? brief.checklist,
    questions,
    reply: s.reply ?? replyText(questions, s.style, s.round),
  }
}
