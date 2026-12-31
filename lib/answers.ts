import type { Point } from './types'

/** The answer most readers gave, or the one we read in the client's reply. */
export function commonAnswer(p: Point): string | undefined {
  if (p.value) return p.value
  const count = (a: string) => p.answers.filter(x => x.answer === a).length
  return [...p.answers].sort((a, b) => count(b.answer) - count(a.answer))[0]?.answer
}
