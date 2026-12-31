import { z } from 'zod'
import type { Verdict } from '../types'
import { callClaude, CHECKER_MODEL, READ_ONLY, wrap } from './client'

export interface Item { id: string; question: string; answer: string; quote: string }

const Results = z.object({
  results: z.array(z.object({ id: z.string(), verdict: z.enum(['settles', 'partly', 'unrelated']) })),
})

const SYSTEM = `You check evidence. Each item has a question about a website job, an answer someone gave, and the client's words they quoted for it. You see nothing else, on purpose.

Decide what the quoted words do on their own:
- settles: a careful builder could act on this answer from these words alone. No other answer fits them.
- partly: the words are about this question, but another answer would fit them too. Ranges, "about", "maybe", "soon" and "easy" are partly.
- unrelated: the words do not answer this question, even if the answer sounds likely.

When unsure between two, choose the weaker one. Return one result for every id.

${READ_ONLY}`

/** One call checks every quote. Anything that goes wrong comes back as "failed", never as proof. */
export async function checkQuotes(items: Item[], signal?: AbortSignal): Promise<Record<string, Verdict>> {
  const verdicts: Record<string, Verdict> = Object.fromEntries(items.map(i => [i.id, 'failed']))
  if (!items.length) return verdicts
  try {
    const { results } = await callClaude({
      model: CHECKER_MODEL, system: SYSTEM, user: wrap('client_quotes', JSON.stringify(items, null, 1)), schema: Results, signal,
    })
    for (const r of results) if (r.id in verdicts) verdicts[r.id] = r.verdict
  } catch { /* every id stays "failed" */ }
  return verdicts
}
