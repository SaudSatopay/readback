import { z } from 'zod'
import { DECISIONS } from '../decisions'
import type { ReaderId, Reading } from '../types'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './client'

const READERS: Record<ReaderId, string> = {
  freelancer: 'a freelance web developer who works alone',
  studio: 'a designer at a small web studio',
  shop: 'a developer who mostly builds online shops',
  budget: 'a builder of low-cost sites from ready-made templates',
  agency: 'a project manager at a web agency',
}
const NEEDED = 3

const quote = z.string().nullable()
const Plan = z.object(Object.fromEntries(DECISIONS.map(d => [d.id, z.object({
  answer: d.answers === 'number' ? z.number() : z.enum(d.answers as [string, ...string[]]),
  quote,
})])))

const today = () => new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date())

const system = (who: string) => `You are ${who}. A client has sent the message below and you must plan the job from it alone.

For each question, give:
- answer: what you would really put in your plan. Always answer, even when the message does not say.
- quote: the client's words that settle it, or null when the message does not say.

Rules for quotes:
- Copy one unbroken piece of the message, character for character, at most 20 words.
- Never quote words that only hint at the answer. If you had to decide it yourself, the quote is null.

${READ_ONLY}

Today is ${today()}.

Questions:
${DECISIONS.map(d => `- ${d.id}: ${d.reader} Answer with ${d.answers === 'number' ? 'a whole number' : d.answers.join(' or ')}.`).join('\n')}`

/** Five readers plan the same job on their own. Throws unless at least three finish. */
export async function readAll(message: string, onDone: (done: number) => void, signal?: AbortSignal): Promise<Reading[]> {
  let done = 0
  const results = await Promise.allSettled((Object.keys(READERS) as ReaderId[]).map(async reader => {
    const plan = await callClaude({ model: READER_MODEL, system: system(READERS[reader]), user: wrap('client_message', message), schema: Plan, signal })
    onDone(++done)
    return DECISIONS.map((d): Reading => {
      const { answer, quote } = plan[d.id]
      return { reader, decision: d.id, answer: typeof answer === 'number' ? String(Math.max(1, Math.round(answer))) : answer, quote }
    })
  }))
  const finished = results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
  if (finished.length < NEEDED) throw new AiError(`only ${finished.length} readers finished`)
  return finished.flat()
}
