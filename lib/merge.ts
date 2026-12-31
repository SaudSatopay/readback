import { commonAnswer } from './answers'
import type { Point, Review } from './types'

const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[a-z]{3,9}\b/i

/** True when a new, settled answer repeats the old one. A vaguer answer never does. */
function repeats(old: Point, now: Point) {
  const before = commonAnswer(old)
  if (now.label !== 'confirmed' || before === undefined) return false
  // Days are counted from today, so the same date can come out one day apart.
  const day = (q: string | null) => q?.match(DAY)?.[0].toLowerCase()
  if (old.id === 'deadline' && Math.abs(Number(before) - Number(now.value)) === 1) return day(old.quote) !== undefined && day(old.quote) === day(now.quote)
  return before === now.value
}

/** Adds what the client's reply settled. A reply that contradicts them makes the point unclear again. */
export function mergeReply(review: Review, found: Point[]): Review {
  const look = found.find(p => p.id === 'look')
  const points = review.points.map(old => {
    if (look && old.kind === 'vague' && old.category !== 'date') return { ...old, label: 'confirmed' as const }
    const now = found.find(p => p.id === old.id)
    if (!now) return old
    const kept = { answers: old.answers, title: old.title, kind: old.kind, category: now.category ?? old.category }
    if (old.label !== 'confirmed') return { ...now, ...kept }
    if (repeats(old, now)) return old
    return {
      ...now, ...kept, label: 'unclear' as const,
      question: `First you wrote “${old.quote}”, then “${now.quote}”. Which one is right?`,
      trace: now.trace && { ...now.trace, rule: 'The client’s reply says something different from the first message' },
    }
  })
  return { ...review, points: look ? [...points.filter(p => p.id !== 'look'), look] : points }
}
