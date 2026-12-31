import { z } from 'zod'
import { checkQuotes, type Item } from './ai/check'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './ai/client'
import { today } from './ai/readers'
import { bareYes } from './brief'
import { sentenceAt } from './context'
import { DECISIONS } from './decisions'
import { isRange } from './label'
import { mask } from './mask'
import { findQuote, locateQuote } from './match'
import { ownWords } from './quoted'
import type { Point } from './types'

/** A detail the client mentioned that needs its own question, such as "some booking thing". */
export interface Extra { id: string; title: string; question: string }
export interface ReplyInput {
  /** What the client wrote back. */
  reply: string
  /** The message the user really sent, so "2. yes" points to the right question. */
  sent: string
  extra: Extra[]
}

const words = z.string().nullable()
interface Answer { answer?: string | number | null; quote: string | null; asked?: string | null }
const Answers = z.object({
  ...Object.fromEntries(DECISIONS.map(d => [d.id, z.object({
    answer: (d.answers === 'number' ? z.number() : z.enum(d.answers as [string, ...string[]])).nullable(), quote: words, asked: words,
  })])),
  look: z.object({ quote: words }),
  extra: z.array(z.object({ id: z.string(), quote: z.string() })),
}) as unknown as z.ZodType<Record<string, Answer> & { extra: { id: string; quote: string }[] }>

const system = `A web builder sent a client some questions. You read the client's reply.

For each point, give the client's answer and the words that give it. Use null when the reply does not settle it.
- "Yes" or "ok" answers the question it replies to. Match numbered answers to numbered questions.
- Handing the choice back, such as "whatever you think", is not an answer.
- quote: one unbroken piece of the client's reply, copied character for character. Never quote the builder.
- asked: the builder's question it answers, copied character for character from the builder's message, or null.

Points:
${DECISIONS.map(d => `- ${d.id}: ${d.reader} ${d.answers === 'number' ? 'A whole number.' : `One of: ${d.answers.join(', ')}.`}`).join('\n')}
- look: words that name a website, brand or style the client likes.
- extra: for each extra detail listed, the words in the reply that explain it. Leave it out when there are none.

${READ_ONLY}`

/** Reads the client's answer to our questions. Throws an AiError rather than guess. Spans point into the reply. */
export async function readReply({ reply, sent, extra }: ReplyInput, signal?: AbortSignal): Promise<Point[]> {
  const safe = ownWords(mask(reply))
  const read = await callClaude({
    model: READER_MODEL, system, schema: Answers, signal,
    user: [`Today is ${today()}.`, wrap('builder_message', sent), wrap('extra_details', extra.map(e => `${e.id}: ${e.question}`).join('\n')), wrap('client_reply', safe)].join('\n\n'),
  })
  const locate = (quote: string | null) => {
    const span = quote ? locateQuote(safe, quote) : null
    return span && { span, quote: safe.slice(span.start, span.end), sentence: sentenceAt(safe, span) }
  }

  const drafts: { item: Item; build: (verdict: 'settles' | 'partly') => Point | null }[] = []
  const trace = (verdict: 'settles' | 'partly', rule: string) => ({ quoted: 1, total: 1, verdict, rule })
  const answered = 'The client’s reply answers this, and the check agreed'

  for (const d of DECISIONS) {
    const { answer, quote, asked } = read[d.id]
    const at = locate(quote)
    if (!at || answer == null) continue
    const value = typeof answer === 'number' ? String(Math.max(0, Math.round(answer))) : answer
    const question = asked && findQuote(sent, asked) ? asked : null
    // "Yes" means nothing unless we know which question it answers.
    const lost = bareYes(at.quote) && !question
    const range = isRange(d.id, at.quote)
    drafts.push({
      // Name the point in the answer. A bare "Yes" beside "Nobody needs to pay on the site, is that right?" can be read either way.
      item: {
        id: d.id, quote: at.quote, sentence: at.sentence,
        question: `${d.check(value)}${question ? ` The client was answering this question: “${question}”` : ''}`,
        // A number of days can't be seen in "by 15 February", so it stays out.
        answer: question && d.id !== 'deadline' ? `yes, ${d.title}: ${d.answers === 'number' ? d.show(value) : value.replace(/_/g, ' ')}` : 'yes',
      },
      build: verdict => {
        const settled = verdict === 'settles' && !range && !lost
        return {
          id: d.id, kind: 'decision', title: d.title, label: settled ? 'confirmed' : 'unclear', category: d.category === 'feature' && value === 'no' ? 'constraint' : d.category,
          quote: at.quote, span: at.span, answers: [], question: settled ? null : d.ask.unclear(at.quote), from: 'reply', value,
          trace: trace(verdict, settled ? answered : lost ? 'We can’t tell which question this answers' : range ? 'The client gave a range, not one answer' : 'The client’s reply only partly answers this'),
        }
      },
    })
  }
  const details = [
    { id: 'look', title: 'Look and feel', question: 'Which website, brand or style does the client like?', quote: read.look?.quote ?? null },
    ...read.extra.flatMap(x => { const e = extra.find(y => y.id === x.id); return e ? [{ ...e, quote: x.quote }] : [] }),
  ]
  for (const e of details) {
    const at = locate(e.quote)
    if (!at) continue
    drafts.push({
      item: { id: e.id, question: e.question, answer: at.quote, quote: at.quote, sentence: at.sentence },
      build: verdict => verdict !== 'settles' ? null : {
        id: e.id, kind: 'stated', title: e.title, label: 'confirmed', category: e.id === 'look' ? 'constraint' : null, quote: at.quote, span: at.span,
        answers: [], question: null, from: 'reply', value: '', trace: trace(verdict, answered),
      },
    })
  }

  const verdicts = await checkQuotes(drafts.map(d => d.item), signal)
  if (drafts.length && drafts.every(d => (verdicts[d.item.id] ?? 'failed') === 'failed')) throw new AiError('check failed')
  return drafts.flatMap(d => {
    const verdict = verdicts[d.item.id] ?? 'failed'
    const point = verdict === 'unrelated' ? null : d.build(verdict === 'settles' ? 'settles' : 'partly')
    return point ? [point] : []
  })
}
