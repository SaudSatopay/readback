import { DECISIONS } from './decisions'
import type { DecisionId, Review } from './types'

export interface Scored { id: DecisionId; guess: string; saidByClient: boolean }

/** Compares the user's own guesses with what the client really said. */
export function scoreGuess(guess: Partial<Record<DecisionId, string>>, review: Review): Scored[] {
  return DECISIONS.flatMap(d => {
    const mine = guess[d.id]
    const point = review.points.find(p => p.id === d.id)
    return mine && point ? [{ id: d.id, guess: mine, saidByClient: point.label === 'confirmed' }] : []
  })
}
