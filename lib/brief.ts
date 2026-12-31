import { commonAnswer } from './answers'
import { decision, PHOTOS_AND_LOGO } from './decisions'
import { replyText } from './export'
import { pagesToBuild } from './pages'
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

export interface Question { id: string; text: string; /** The client touched on it, so it comes before anything they never mentioned. */ raised?: true; /** Another point the same question asks about. */ also?: string }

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
  const rest = points.filter(p => p.kind !== 'vague' && p.label !== 'confirmed' && p.question).map((p): Question => ({ id: p.id, text: p.question!, ...(p.label === 'unclear' && { raised: true }) }))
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
  const rest = questions.filter(q => !first.includes(q))
  // No quote without a date and a size. Then what the client raised, then what they never mentioned.
  const rank = (q: Question) => (q.id === 'deadline' || q.id === 'pages' ? 0 : q.raised ? 1 : 2)
  const chosen = new Set([...first.slice(0, MAX_QUESTIONS), ...[0, 1, 2].flatMap(n => rest.filter(q => rank(q) === n)).slice(0, room)])
  return questions.filter(q => chosen.has(q))
}

/** Work that a settled answer hands to the builder. */
const WORK: Record<string, [answer: string, text: string]> = { text_by: ['builder', 'Write the page text'], photos_by: ['builder', 'Find or make the photos'], logo: ['needs_one', 'Make the logo'] }

/** What one settled point adds to the checklist: every named page, everything the site must have, and the builder's own part. */
function toDo(p: Point): Task[] {
  const task = (text: string, id = p.id): Task => ({ id, text, done: false })
  if (p.kind === 'decision' && WORK[p.id]) return commonAnswer(p) === WORK[p.id][0] ? [task(WORK[p.id][1])] : []
  const list = p.id === 'pages' || /^(?:core |main |named )?page(?:s| list| names)$/i.test(p.title), pages = list ? pagesToBuild(p.text ?? p.quote ?? '') : []
  if (pages.length) return pages.map(name => task(`${name} page`, `pages:${name.toLowerCase()}`))
  const mine = p.category === 'responsibility' && /^\W*(?:(?:you|aap)\b|(?:please|kindly) (?!note|see|find|be|let|call|send|check|remember))/i.test(p.quote ?? '')
  if (!mine && p.category !== 'deliverable' && p.category !== 'feature') return []
  // "WhatsApp button: a WhatsApp button" says it twice.
  const words = p.text ?? p.quote ?? '', same = words.toLowerCase().replace(/^(?:an?|the)\s+/, '')
  if (p.kind === 'stated' && same === p.title.toLowerCase()) return [task(p.title)]
  return [task(p.kind === 'stated' && (p.text || p.id.startsWith('listed-')) && same.startsWith(p.title.toLowerCase()) ? words[0].toUpperCase() + words.slice(1) : `${p.title}: ${settledValue(p, true)}`)]
}

/** Builds the brief from confirmed points only. Everything else reads "To be confirmed". */
export function buildBrief(review: Review): Brief {
  const points = review.points.filter(p => p.kind !== 'vague')
  const look = lookQuestion(review.points)

  const fields = points.map(p => ({ id: p.id, title: p.title, value: p.label === 'confirmed' && p.quote ? settledValue(p) : TBC }))
  if (look) fields.push({ id: 'look', title: 'Look and feel', value: TBC })

  const checklist = points.filter(p => p.label === 'confirmed').flatMap(toDo)

  const questions = pickSix(openQuestions(review.points))

  return { fields, checklist, questions, reply: replyText(questions, 'friendly') }
}
