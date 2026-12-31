import type { checkReply, Heard } from '@/lib/ai/check'
import type { Does, Verdict } from '@/lib/types'

type Quotes = (items: Heard[]) => Promise<Record<string, Verdict>>
const AS: Record<Verdict, Does | 'failed'> = { settles: 'answers', partly: 'partly', unrelated: 'unrelated', failed: 'failed' }

/** Lets tests written for the first check also drive the check of a reply. "settles" becomes "answers". */
export const viaQuotes = (checkQuotes: Quotes): typeof checkReply => async ({ items }) => {
  const verdicts = items.length ? await checkQuotes(items) : {}
  return {
    results: Object.fromEntries(items.map(i => [i.id, { does: AS[verdicts[i.id] ?? 'failed'], now: null }])), missed: [], asked: [],
    failed: items.length > 0 && items.every(i => (verdicts[i.id] ?? 'failed') === 'failed'),
  }
}
