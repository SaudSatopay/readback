import { z } from 'zod'
import { DECISIONS } from '../decisions'
import type { ReaderId, Reading } from '../types'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './client'

const READERS: Record<ReaderId, string> = {
  freelancer: 'a freelance web developer who works alone and keeps jobs simple',
  studio: 'a designer at a small web studio who cares most about how a site looks and reads',
  shop: 'a developer who mostly builds online shops, so you think about selling and paying first',
  budget: 'a builder of low-cost sites from ready-made templates, who keeps everything small and quick',
  agency: 'a project manager at a web agency, who plans time for writing, reviews and handover',
}
const NEEDED = 3
/** After this long, three finished readers are enough. */
const PATIENCE_MS = 20_000

const quote = z.string().nullable()
const Plan = z.object(Object.fromEntries(DECISIONS.map(d => [d.id, z.object({
  answer: d.answers === 'number' ? z.number() : z.enum(d.answers as [string, ...string[]]),
  quote,
})])))

export const today = () => new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date())

const system = (who: string) => `You are ${who}. A client has sent the message below and you must plan the job from it alone.

For each question, give:
- answer: the figure or choice you would really put in your own plan. When the message does not say, decide it yourself, the way you usually would for a job like this. Never answer 0 to mean "not stated".
- quote: the client's words about this point, or null when the message says nothing about it. Quote them even when they leave it partly open, as in "about 5 pages" or "easy to update".

Rules for quotes:
- Copy one unbroken piece of the message, character for character, at most 20 words. Prefer the full phrase that carries the meaning.
- Never quote words that are about something else.

${READ_ONLY}

Today is ${today()}.

Questions:
${DECISIONS.map(d => `- ${d.id}: ${d.reader} Answer with ${d.answers === 'number' ? 'a whole number' : d.answers.join(' or ')}.`).join('\n')}`

/** Five readers plan the same job on their own. Throws unless at least three finish. */
export function readAll(message: string, onDone: (done: number) => void, signal?: AbortSignal): Promise<Reading[]> {
  const ids = Object.keys(READERS) as ReaderId[]
  const plans = new Map<ReaderId, Reading[]>()
  let failed = 0, late = false

  return new Promise((resolve, reject) => {
    const settle = () => {
      const everyone = plans.size + failed === ids.length
      if (!everyone && !(late && plans.size >= NEEDED)) return
      clearTimeout(timer)
      if (plans.size >= NEEDED) resolve(ids.flatMap(id => plans.get(id) ?? []))
      else reject(new AiError(`only ${plans.size} readers finished`))
    }
    const timer = setTimeout(() => { late = true; settle() }, PATIENCE_MS)
    for (const reader of ids) {
      callClaude({ model: READER_MODEL, system: system(READERS[reader]), user: wrap('client_message', message), schema: Plan, signal }).then(plan => {
        plans.set(reader, DECISIONS.flatMap((d): Reading[] => {
          const { answer, quote } = plan[d.id]
          // A zero without a quote means "no idea". Showing it as a guess would be inventing one.
          if (typeof answer === 'number' && Math.round(answer) < 1 && !quote) return []
          return [{ reader, decision: d.id, answer: typeof answer === 'number' ? String(Math.max(0, Math.round(answer))) : answer, quote }]
        }))
        onDone(plans.size)
      }).catch(() => { failed++ }).then(settle)
    }
  })
}
