import { buildBrief, covers, MAX_QUESTIONS, openQuestions, pickSix, TBC, type Question, type Task } from './brief'
import { decision, DECISIONS } from './decisions'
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
  /** Exactly what the user typed, so the field keeps a space while they are still typing. */
  typed?: string
  /** The marker number. Null for rows the client settled. */
  number: number | null
  point: Point | null
  quote: string | null
  question: string | null
  asked: boolean
  /** The client replaced an earlier answer. */
  updated: boolean
  /** Earlier answers, oldest first. */
  was: { words: string; round: number; by: 'client' | 'you' }[]
  /** A wish or condition that changes nothing yet. */
  maybe: string | null
  /** The client asks the user something. */
  asksYou: boolean
}

export interface View { rows: Row[]; /** The client's questions that the user hasn't answered yet. */ waiting: string[]; settled: number; checklist: Task[]; questions: Question[]; reply: string; /** Six questions are already chosen, so another would push one out. */ full: boolean }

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
        id: f.id, title: f.title[0].toUpperCase() + f.title.slice(1), value, state, ...(f.id in s.edits && { typed: s.edits[f.id] }), number: base === 'confirmed' && value !== TBC ? null : ++number, point, quote,
        question: texts.get(f.id) ?? null, asked: questions.some(q => covers(q, f.id)),
        updated: state === 'confirmed' && point?.changed !== undefined, maybe: point?.maybe ?? null, asksYou: !!point?.asks,
        was: (point?.was ?? []).map(w => ({ words: w.point.text ?? w.point.quote ?? '', round: w.round, by: w.by })),
      }
    })

  return {
    rows, waiting: rows.filter(r => r.asksYou && r.state !== 'yours').map(r => r.quote!),
    settled: rows.filter(r => r.state === 'confirmed' || r.state === 'yours').length,
    checklist: [
      ...brief.checklist.filter(t => !s.tasks.removed.includes(t.id)).map(t => ({ ...t, text: s.tasks.text[t.id] ?? t.text, done: s.tasks.done[t.id] ?? false })),
      ...s.tasks.added,
    ],
    questions,
    reply: s.reply ?? replyText(questions, s.style, s.round, rows.filter(r => r.updated && r.point?.changed === s.round)
      .map(r => (r.point?.kind === 'decision' || r.title.split(' ').length < 3 ? r.title.toLowerCase() : `“${r.title}”`)),
    rows.filter(r => r.asksYou && r.state === 'yours').map(r => ({ asked: r.quote!, answer: r.value }))),
    full: open.filter(q => q.id === 'look' || s.pinned.includes(q.id)).length >= MAX_QUESTIONS,
  }
}

/** What changes when the client answers. Their words replace what the user had typed, but only for the points they answered now. */
export function afterReply(s: Session, found: Point[]): Partial<Session> {
  const round = s.round + 1
  const merged = mergeReply(s.review, found, round)
  // The user's answers to the client's questions went out with the last reply, so the next one doesn't repeat them.
  const review = { ...merged, points: merged.points.map(p => { if (!p.asks || !s.edits[p.id]?.trim()) return p; const { asks: _a, ...rest } = p; void _a; return rest }) }
  if (!found.length) return { review }
  const before = new Map(s.review.points.map(p => [p.id, p]))
  const answered = new Set(review.points.filter(p => { const old = before.get(p.id); return !old || p.label !== old.label || p.quote !== old.quote || p.text !== old.text }).map(p => p.id))
  const rest = <T>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([id]) => !answered.has(id)))
  // A ticked item whose content changed is not done any more.
  return { review, edits: rest(s.edits), tasks: { ...s.tasks, done: rest(s.tasks.done), text: rest(s.tasks.text) }, reply: null, sent: null, round }
}

/** A tab that was open during an update may hold old questions, which could repeat a guess, and miss a newer decision. */
export function upgrade(s: Session): Session {
  const points = s.review.points.map((p): Point => {
    const d = p.kind === 'decision' ? decision(p.id) : undefined
    return d ? { ...p, title: d.title, question: p.label === 'assumed' || p.label === 'open' ? d.ask.open : p.question } : p
  })
  const missing = DECISIONS.filter(d => s.review.scope !== 'other' && !points.some(p => p.id === d.id))
    .map((d): Point => ({ id: d.id, kind: 'decision', title: d.title, label: 'open', category: d.category, quote: null, span: null, answers: [], question: d.ask.open, trace: null }))
  return { ...s, review: { ...s.review, points: [...points, ...missing] } }
}
