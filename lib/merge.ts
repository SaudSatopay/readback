import { commonAnswer } from './answers'
import { decision } from './decisions'
import { quoted, quotedEnd } from './say'
import type { Does, Past, Point, Review } from './types'

const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[a-z]{3,9}\b/i
const words = (p: Point) => p.text ?? p.quote ?? ''

/** The simple comparison, for when the check gave no usable word about a point that was already settled. */
function compared(old: Point, now: Point): Does {
  if (now.label !== 'confirmed') return 'partly'
  if (old.kind === 'stated') return words(old).toLowerCase() === words(now).toLowerCase() ? 'same' : 'differs'
  // Days are counted from today, so the same date can come out one day apart.
  const before = commonAnswer(old), day = (q: string | null) => q?.match(DAY)?.[0].toLowerCase()
  if (old.id === 'deadline' && Math.abs(Number(before) - Number(now.value)) === 1) return day(old.quote) !== undefined && day(old.quote) === day(now.quote) ? 'same' : 'differs'
  return before !== undefined && before === now.value ? 'same' : 'differs'
}

const past = (point: Point, round: number, by: Past['by']): Past[] => {
  const { was = [], maybe: _maybe, ...rest } = point
  void _maybe
  return [...was, { point: rest, round, by }]
}
/** Drops what only the way from the server needs. */
const plain = ({ does: _d, said: _s, place: _p, joined: _j, ...p }: Point): Point => { void _d; void _s; void _p; void _j; return p }

function join(old: Point, heard: Point, round: number): Point {
  const now = { ...plain(heard), answers: old.answers, title: old.title, kind: old.kind, category: heard.category ?? old.category }
  if (old.label !== 'confirmed') return { ...now, ...(old.was && { was: old.was }) }

  const does = !heard.does || heard.does === 'answers' ? compared(old, heard) : heard.does
  // A wish or a condition. The agreed answer stays, and the user sees the sentence.
  if (does === 'wish') return { ...old, maybe: heard.said ?? heard.quote ?? undefined }
  if (does === 'same') return old.maybe ? { ...old, maybe: undefined } : old
  const was = past(old, round, 'client')
  if (now.label !== 'confirmed') return { ...now, was }
  if (does === 'adds' || does === 'replaces') return { ...now, was, changed: round, ...(heard.joined && { text: `${words(old)}; ${heard.quote}` }) }
  return {
    ...now, was, text: undefined, label: 'unclear',
    question: `First you wrote ${quoted(old.quote ?? '')}, then ${quotedEnd(now.quote ?? '')} Which one is right?`,
    trace: now.trace && { ...now.trace, rule: 'The client’s reply says something different from before, and doesn’t say that it’s a change' },
  }
}

/**
 * Adds what the client's reply settled. A clear change replaces the old answer and keeps it on record,
 * a maybe changes nothing, and a different answer without any sign of a change is asked about.
 */
export function mergeReply(review: Review, found: Point[], round = 2): Review {
  const look = found.find(p => p.id === 'look')
  const points = review.points.map(old => {
    if (look?.label === 'confirmed' && old.kind === 'vague' && old.category !== 'date') return { ...old, label: 'confirmed' as const }
    const now = found.find(p => p.id === old.id)
    return now ? join(old, now, round) : old
  })
  // New in this answer, such as "we also need a blog". The same words may also have changed a decision, so only the older lines count.
  const known = new Set(review.points.map(p => words(p).toLowerCase()))
  const added = found.filter(p => p.id.startsWith('new-') && !known.has(words(p).toLowerCase())).map(p => ({ ...plain(p), id: `r${round}-${p.id}` }))
  // A decision we didn't ask about, because the job isn't a website.
  const extra = found.filter(p => decision(p.id) && !review.points.some(o => o.id === p.id)).map(plain)
  return { ...review, points: [...points, ...extra, ...added, ...(look && !review.points.some(p => p.id === 'look') ? [plain(look)] : [])] }
}

/** The user brings the previous answer back. The newer one moves into the history. */
export function putBack(review: Review, id: string, round: number): Review {
  return {
    ...review,
    points: review.points.map(p => {
      const last = p.id === id ? p.was?.at(-1) : undefined
      if (!last) return p
      return { ...last.point, was: [...p.was!.slice(0, -1), ...past({ ...p, was: [] }, round, 'you')] }
    }),
  }
}
