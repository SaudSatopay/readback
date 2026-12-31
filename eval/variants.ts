/** The set-ups we compare. Each one sees the same message, the same readings and the same rules, so only the number of readers differs. */
import { checkQuotes, type Item } from '../lib/ai/check'
import { DECISIONS } from '../lib/decisions'
import { sentenceAt } from '../lib/context'
import { labelDecision, pickQuote } from '../lib/label'
import { findQuote } from '../lib/match'
import type { DecisionId, Label, ReaderId, Reading, Verdict } from '../lib/types'

export interface Variant { name: string; readers: ReaderId[]; /** How many readers must quote the client. */ needed: number; checked: boolean }

export const VARIANTS: Variant[] = [
  { name: 'one reader, no check', readers: ['freelancer'], needed: 1, checked: false },
  { name: 'one reader and the check', readers: ['freelancer'], needed: 1, checked: true },
  { name: 'three readers and the check', readers: ['freelancer', 'shop', 'agency'], needed: 2, checked: true },
  { name: 'five readers and the check (the live site)', readers: ['freelancer', 'studio', 'shop', 'budget', 'agency'], needed: 3, checked: true },
]

/** Labels one message the way a set-up would, from readings that were made once and shared by all of them. */
export async function labelWith(v: Variant, readings: Reading[], message: string, check: typeof checkQuotes = checkQuotes): Promise<Record<DecisionId, Label>> {
  const of = (id: DecisionId) => readings.filter(r => r.decision === id && v.readers.includes(r.reader))
  const items: Item[] = DECISIONS.flatMap(d => {
    const pick = pickQuote(of(d.id), message)
    return pick ? [{ id: d.id, question: d.check(pick.answer), answer: 'yes', quote: pick.quote, sentence: sentenceAt(message, findQuote(message, pick.quote)!).slice(0, 400) }] : []
  })
  const verdicts: Record<string, Verdict> = v.checked ? await check(items) : Object.fromEntries(items.map(i => [i.id, 'settles']))
  return Object.fromEntries(DECISIONS.map(d => [d.id, labelDecision(of(d.id), message, verdicts[d.id] ?? 'failed', v.needed).label])) as Record<DecisionId, Label>
}

/** The value below which `share` of the numbers lie. */
export function quantile(values: number[], share: number) {
  const s = [...values].sort((a, b) => a - b), at = (s.length - 1) * share, low = Math.floor(at)
  return s.length ? s[low] + (s[Math.min(low + 1, s.length - 1)] - s[low]) * (at - low) : 0
}
