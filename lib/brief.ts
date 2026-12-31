import type { Point, Review } from './types'

export const TBC = 'To be confirmed'
export const MAX_QUESTIONS = 6

export interface Question { id: string; text: string }
export interface Field { id: string; title: string; value: string }
export interface Task { id: string; text: string; done: boolean }
export interface Brief { fields: Field[]; checklist: Task[]; questions: Question[]; reply: string }

const isLook = (p: Point) => p.kind === 'vague' && p.label === 'unclear'

/** One question for every vague word about the look, such as "modern" and "simple". */
export function lookQuestion(points: Point[]): Question | null {
  const words = [...new Set(points.filter(isLook).map(p => p.quote!.toLowerCase()))].map(w => `“${w}”`)
  if (!words.length) return null
  const list = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]
  return { id: 'look', text: `You said ${list}. Can you share one or two sites you like?` }
}

export function replyText(questions: Question[]): string {
  if (!questions.length) return 'Hi, thanks for this. Your message covers everything we need, so we have no questions.'
  const list = questions.map((q, i) => `${i + 1}. ${q.text}`).join('\n')
  return `Hi, thanks for this. Before we quote, a few quick questions:\n\n${list}\n\nOnce we have these, we can send you a clear quote.`
}

/** Builds the brief from confirmed points only. Everything else reads "To be confirmed". */
export function buildBrief(review: Review): Brief {
  const points = review.points.filter(p => p.kind !== 'vague')
  const look = lookQuestion(review.points)

  const fields = points.map(p => ({ id: p.id, title: p.title, value: p.label === 'confirmed' && p.quote ? p.quote : TBC }))
  if (look) fields.push({ id: 'look', title: 'Look and feel', value: TBC })

  const checklist = points
    .filter(p => p.label === 'confirmed' && (p.category === 'deliverable' || p.category === 'feature'))
    .map(p => ({ id: p.id, text: `${p.title}: “${p.quote}”`, done: false }))

  const questions = points
    .filter(p => p.label !== 'confirmed' && p.question)
    .map(p => ({ id: p.id, text: p.question! }))
    .slice(0, look ? MAX_QUESTIONS - 1 : MAX_QUESTIONS)
  if (look) questions.push(look)

  return { fields, checklist, questions, reply: replyText(questions) }
}
