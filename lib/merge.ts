import { commonAnswer } from './answers'
import { dateIn } from './context'
import { nextPages, pageNames, samePages } from './pages'
import { listed, quoted, quotedEnd, wrote } from './say'
import type { Past, Point, Review } from './types'

const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[a-z]{3,9}\b/i
const numbers = (text: string | null) => (text?.match(/\d[\d,.]*\d|\d/g) ?? []).map(n => n.replace(/[,.]/g, ''))
const words = (p: Point) => p.text ?? p.quote ?? ''

/** True when a new, settled answer repeats the old one. A vaguer answer never does. */
function repeats(old: Point, now: Point) {
  if (now.label !== 'confirmed') return false
  if (old.kind === 'stated') return words(old).toLowerCase() === words(now).toLowerCase()
  const before = commonAnswer(old)
  if (before === undefined) return false
  // Days are counted from today, so the same date can come out one day apart.
  const day = (q: string | null) => q?.match(DAY)?.[0].toLowerCase()
  if (old.id === 'deadline' && Math.abs(Number(before) - Number(now.value)) === 1) return day(old.quote) !== undefined && day(old.quote) === day(now.quote)
  // Three pages are not the same three pages when one was swapped.
  const names = old.names ?? pageNames(old.quote ?? '')
  return before === now.value && !(now.names && names.length && !samePages(names, now.names))
}

const past = (point: Point, round: number, by: Past['by']): Past[] => {
  const { was = [], maybe: _maybe, ...rest } = point
  void _maybe
  return [...was, { point: rest, round, by }]
}

/** Works out the new page list, and checks that the new number fits it. */
function withPages(old: Point, now: Point): Point {
  const before = old.names ?? pageNames(old.quote ?? '')
  const names = nextPages(before, now.said ?? now.quote ?? '', now.near)
  if (!names) return now
  const total = numbers(now.quote).length || /\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(now.quote ?? '') ? Number(now.value) : names.length
  if (total === names.length) return { ...now, names, value: String(total), text: `${total} ${total === 1 ? 'page' : 'pages'}: ${listed(names)}` }
  return {
    ...now, label: 'unclear', change: undefined,
    question: wrote(now.quote!, `That gives ${names.length} pages: ${listed(names)}. Which ${total > names.length ? 'others ' : 'ones '}do you need?`),
    trace: now.trace && { ...now.trace, rule: 'The new number of pages doesn’t match the new list' },
  }
}

/** One settled detail, such as a budget, and a later sentence about it. A different amount needs a word that announces a change. */
function detail(old: Point, now: Point): 'conflict' | 'update' {
  const a = numbers(words(old)), b = numbers(words(now))
  return now.change !== 'replace' && a.length > 0 && b.length > 0 && !a.some(n => b.includes(n)) ? 'conflict' : 'update'
}

function join(old: Point, heard: Point, round: number): Point {
  let now = old.id === 'pages' && heard.label === 'confirmed' ? withPages(old, heard) : heard
  const misfit = now !== heard && now.label === 'unclear'
  if (now.id === 'deadline' && now.change === 'replace' && dateIn(now.quote ?? '')) now = { ...now, text: dateIn(now.quote!)! }
  const change = now.change
  const { change: _c, said: _s, near: _n, ...kept } = { ...now, answers: old.answers, title: old.title, kind: old.kind, category: now.category ?? old.category }
  void _c; void _s; void _n

  if (old.label !== 'confirmed') return { ...kept, ...(old.was && { was: old.was }) }
  // A wish or a condition. The agreed answer stays, and the user sees the sentence.
  if (change === 'maybe') return { ...old, maybe: heard.said ?? heard.quote ?? undefined }
  if (repeats(old, now)) return old

  const was = past(old, round, 'client')
  if (misfit) return { ...kept, was }
  if (old.kind === 'stated' && now.label === 'confirmed' && detail(old, now) === 'update') {
    // "Hosting is extra" adds to "₹40,000", so both stay in the brief. A sentence that repeats the amount can stand alone.
    const amounts = numbers(words(old)), whole = change === 'replace' || (amounts.length > 0 && amounts.every(n => numbers(words(now)).includes(n)))
    return { ...kept, was, changed: round, ...(!whole && { text: `${words(old)}; ${words(now)}` }) }
  }
  if (change === 'replace') return now.label === 'confirmed' ? { ...kept, was, changed: round } : { ...kept, was }
  return {
    ...kept, was, label: 'unclear',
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
    if (look && old.kind === 'vague' && old.category !== 'date') return { ...old, label: 'confirmed' as const }
    const now = found.find(p => p.id === old.id)
    return now ? join(old, now, round) : old
  })
  // New in this answer, such as "we also need a blog".
  const known = new Set(points.map(p => words(p).toLowerCase()))
  const added = found.filter(p => p.id.startsWith('new-') && !known.has(words(p).toLowerCase()))
    .map(({ change: _c, said: _s, near: _n, ...p }) => { void _c; void _s; void _n; return { ...p, id: `r${round}-${p.id}` } })
  return { ...review, points: [...(look ? points.filter(p => p.id !== 'look') : points), ...added, ...(look ? [look] : [])] }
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
