import { commonAnswer } from './answers'
import type { Point, Review } from './types'

const sameAnswer = (id: string, a: string | undefined, b: string | undefined) =>
  a !== undefined && (a === b || (id === 'deadline' && Math.abs(Number(a) - Number(b)) <= 1))

/** Adds what the client's reply settled. A reply that contradicts them makes the point unclear again. */
export function mergeReply(review: Review, found: Point[]): Review {
  const look = found.find(p => p.id === 'look')
  const points = review.points.map(old => {
    if (look && old.kind === 'vague' && old.category !== 'date') return { ...old, label: 'confirmed' as const }
    const now = found.find(p => p.id === old.id)
    if (!now) return old
    if (old.label !== 'confirmed') return { ...now, answers: old.answers }
    if (sameAnswer(old.id, commonAnswer(old), now.value)) return old
    return {
      ...now, label: 'unclear' as const, answers: old.answers,
      question: `First you wrote “${old.quote}”, then “${now.quote}”. Which one is right?`,
      trace: now.trace && { ...now.trace, rule: 'The client’s reply says something different from the first message' },
    }
  })
  return { ...review, points: look ? [...points.filter(p => p.id !== 'look'), look] : points }
}
