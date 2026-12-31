import { decision, PHOTOS_AND_LOGO } from './decisions'
import { replyText } from './export'
import { listed } from './say'
import type { Point, Review } from './types'

export const TBC = 'To be confirmed'
export const MAX_QUESTIONS = 6

/** An answer such as "yes" or "2. ok", which says nothing without its question. */
export const bareYes = (quote: string) =>
  /^\W*(?:\d+\s*[.):-]?\s*)?(?:yes|yep|yeah|ok|okay|sure|correct|right|agreed|fine|no|nope|that['’]?s (?:right|fine|correct|ok))(?: please| thanks?)?\W*$/i.test(quote)

/** What the brief shows for a settled point: the client's words, or the answer when their words were only "yes". */
function settledValue(p: Point, short = false) {
  if (p.text) return p.text
  const plain = p.from && p.value && bareYes(p.quote!) ? decision(p.id)?.show(p.value) : undefined
  if (plain) return short ? plain : `${plain} (client said “${p.quote}”)`
  return short ? `“${p.quote}”` : p.quote!
}

export interface Question { id: string; text: string; /** Another point the same question asks about. */ also?: string }

/** True when a question covers a point. */
export const covers = (q: Question, id: string) => q.id === id || q.also === id
export interface Field { id: string; title: string; value: string }
export interface Task { id: string; text: string; done: boolean }
export interface Brief { fields: Field[]; checklist: Task[]; questions: Question[]; reply: string }

const isLook = (p: Point) => p.kind === 'vague' && p.label === 'unclear' && p.category !== 'date'

/** One question for every vague word about the look, such as "modern" and "simple". */
export function lookQuestion(points: Point[]): Question | null {
  const words = [...new Set(points.filter(isLook).map(p => p.quote!.toLowerCase()))].map(w => `“${w}”`)
  if (!words.length) return null
  return { id: 'look', text: `You said ${listed(words)}. Can you share one or two sites you like?` }
}

/** Every question still worth asking, most important first. The one about the look comes last. */
export function openQuestions(points: Point[]): Question[] {
  const look = lookQuestion(points)
  const rest = points.filter(p => p.kind !== 'vague' && p.label !== 'confirmed' && p.question).map(p => ({ id: p.id, text: p.question! }))
  return look ? [...rest, look] : rest
}

/** Joins the photo and logo questions while both are open. */
function pair(questions: Question[]): Question[] {
  const open = (id: string) => questions.find(q => q.id === id && q.text === decision(id)?.ask.open)
  if (!open('photos_by') || !open('logo')) return questions
  return questions.filter(q => q.id !== 'logo').map(q => (q.id === 'photos_by' ? { ...q, text: PHOTOS_AND_LOGO, also: 'logo' } : q))
}

/** Keeps the six that matter most. The look question always keeps its place, or nobody would ask about "modern". */
export function pickSix(all: Question[], pinned: string[] = []): Question[] {
  const questions = pair(all)
  const first = questions.filter(q => q.id === 'look' || pinned.some(id => covers(q, id)))
  const room = Math.max(0, MAX_QUESTIONS - first.length)
  const chosen = new Set([...first.slice(0, MAX_QUESTIONS), ...questions.filter(q => !first.includes(q)).slice(0, room)])
  return questions.filter(q => chosen.has(q))
}

/** Builds the brief from confirmed points only. Everything else reads "To be confirmed". */
export function buildBrief(review: Review): Brief {
  const points = review.points.filter(p => p.kind !== 'vague')
  const look = lookQuestion(review.points)

  const fields = points.map(p => ({ id: p.id, title: p.title, value: p.label === 'confirmed' && p.quote ? settledValue(p) : TBC }))
  if (look) fields.push({ id: 'look', title: 'Look and feel', value: TBC })

  const checklist = points
    .filter(p => p.label === 'confirmed' && (p.category === 'deliverable' || p.category === 'feature'))
    .map(p => ({ id: p.id, text: `${p.title}: ${settledValue(p, true)}`, done: false }))

  const questions = pickSix(openQuestions(review.points))

  return { fields, checklist, questions, reply: replyText(questions, 'friendly') }
}
