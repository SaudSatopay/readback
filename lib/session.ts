import { buildBrief, covers, MAX_QUESTIONS, openQuestions, pickSix, TBC, type Question, type Task } from './brief'
import { replyText, type Style } from './export'
import { mergeReply } from './merge'
import type { DecisionId, Point, Review } from './types'

/** The user's changes to the checklist, kept apart so that it can still follow the brief. */
export interface Tasks { done: Record<string, boolean>; text: Record<string, string>; removed: string[]; added: Task[] }

/** Everything the user has done with one review. Kept in this browser tab only. */
export interface Session {
  message: string
  review: Review
  /** What the user typed into a field, by row id. */
  edits: Record<string, string>
  tasks: Tasks
  /** The reply as it was last copied. The client's answer is read against this text. */
  sent: string | null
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

export interface View { rows: Row[]; settled: number; checklist: Task[]; questions: Question[]; reply: string; /** Six questions are already chosen, so another would push one out. */ full: boolean }

export const newSession = (message: string, review: Review, guess: Session['guess'] = {}): Session => ({
  message, review, edits: {}, tasks: { done: {}, text: {}, removed: [], added: [] }, sent: null, skipped: [], pinned: [], reply: null, style: 'friendly', round: 1, guess,
})

const ORDER = { confirmed: 0, unclear: 1, missing: 2 }

/** Works out what the screen shows. Pure, so the same session always gives the same brief. */
export function view(s: Session): View {
  const brief = buildBrief(s.review)
  const typed = (id: string) => s.edits[id]?.trim()
  const open = openQuestions(s.review.points).filter(q => !typed(q.id) && !s.skipped.includes(q.id))
  const questions = pickSix(open, s.pinned)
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
        id: f.id, title: f.title, value, state, number: base === 'confirmed' && value !== TBC ? null : ++number, point, quote,
        question: texts.get(f.id) ?? null, asked: questions.some(q => covers(q, f.id)),
      }
    })

  return {
    rows,
    settled: rows.filter(r => r.state === 'confirmed' || r.state === 'yours').length,
    checklist: [
      ...brief.checklist.filter(t => !s.tasks.removed.includes(t.id)).map(t => ({ ...t, text: s.tasks.text[t.id] ?? t.text, done: s.tasks.done[t.id] ?? false })),
      ...s.tasks.added,
    ],
    questions,
    reply: s.reply ?? replyText(questions, s.style, s.round),
    full: open.filter(q => q.id === 'look' || s.pinned.includes(q.id)).length >= MAX_QUESTIONS,
  }
}

/** What changes when the client answers. Their words replace anything the user had typed for the same point. */
export function afterReply(s: Session, found: Point[]): Partial<Session> {
  const review = mergeReply(s.review, found)
  if (!found.length) return { review }
  const answered = new Set(review.points.filter(p => p.from === 'reply').map(p => p.id))
  return { review, edits: Object.fromEntries(Object.entries(s.edits).filter(([id]) => !answered.has(id))), reply: null, sent: null, round: s.round + 1 }
}
