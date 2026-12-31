import { z } from 'zod'
import { checkQuotes, type Item } from './ai/check'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './ai/client'
import type { Question } from './brief'
import { DECISIONS } from './decisions'
import { isRange } from './label'
import { mask } from './mask'
import { findQuote } from './match'
import type { Point } from './types'

const quote = z.string().nullable()
const Answers = z.object({
  ...Object.fromEntries(DECISIONS.map(d => [d.id, z.object({
    answer: (d.answers === 'number' ? z.number() : z.enum(d.answers as [string, ...string[]])).nullable(), quote,
  })])),
  look: z.object({ quote }),
}) as unknown as z.ZodType<Record<string, { answer?: string | number | null; quote: string | null }>>

const system = (asked: Question[]) => `A web builder sent a client some questions. You read the client's reply.

For each point, give the client's answer and the exact words that give it. Use null for both when the reply does not settle it. "Yes" or "ok" answers the question it replies to. Handing the choice back, such as "whatever you think", is not an answer.
- quote: one unbroken piece of the reply, copied character for character.

Points:
${DECISIONS.map(d => `- ${d.id}: ${d.reader} ${d.answers === 'number' ? 'A whole number.' : `One of: ${d.answers.join(', ')}.`}`).join('\n')}
- look: words that name a website, brand or style the client likes.

Questions the builder asked, in order:
${wrap('client_questions', asked.map((q, i) => `${i + 1}. (${q.id}) ${q.text}`).join('\n'))}

Today is ${new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date())}.
${READ_ONLY}`

const LOOK = { id: 'look', title: 'Look and feel', category: 'constraint' as const, reader: 'Which website, brand or style does the client like?' }

/** Reads the client's answer to our questions. Throws an AiError rather than guess. */
export async function readReply(reply: string, asked: Question[], signal?: AbortSignal): Promise<Point[]> {
  const safe = mask(reply)
  const read = await callClaude({ model: READER_MODEL, system: system(asked), user: wrap('client_reply', safe), schema: Answers, signal })

  const found = [...DECISIONS, LOOK].flatMap(d => {
    const { answer, quote } = read[d.id] ?? { quote: null }
    const span = quote ? findQuote(safe, quote) : null
    if (!span || (d.id !== 'look' && answer == null)) return []
    const value = typeof answer === 'number' ? String(Math.max(1, Math.round(answer))) : answer ?? ''
    return [{ d, value, quote: safe.slice(span.start, span.end) }]
  })
  const items: Item[] = found.map(({ d, value, quote }) => ({
    id: d.id, question: asked.find(q => q.id === d.id)?.text ?? d.reader, answer: value || quote, quote,
  }))
  const verdicts = await checkQuotes(items, signal)
  if (items.length && Object.values(verdicts).every(v => v === 'failed')) throw new AiError('check failed')

  return found.flatMap(({ d, value, quote }): Point[] => {
    const verdict = verdicts[d.id] ?? 'failed'
    if (verdict === 'unrelated') return []
    const range = 'ask' in d && isRange(d.id, quote)
    const settled = verdict === 'settles' && !range
    if (!('ask' in d) && !settled) return []
    return [{
      id: d.id, kind: 'ask' in d ? 'decision' : 'stated', title: d.title, label: settled ? 'confirmed' : 'unclear',
      category: d.category === 'feature' && value === 'no' ? 'constraint' : d.category, quote, span: null, answers: [],
      question: settled || !('ask' in d) ? null : d.ask.unclear(quote), from: 'reply', value,
      trace: { quoted: 1, total: 1, verdict, rule: settled ? 'The client’s reply answers this, and the check agreed'
        : range ? 'The client gave a range, not one answer' : 'The client’s reply only partly answers this' },
    }]
  })
}
