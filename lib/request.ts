import type { InputError } from './limits'
import type { Step } from './review'
import type { Point, Review } from './types'

export type RequestCode = InputError | 'rate_limited' | 'offline' | 'server'
export class RequestError extends Error {
  constructor(readonly code: RequestCode) { super(code) }
}

/** Reply points come with their place in the client's reply. This puts the real words back and drops the place. */
export const withReplyWords = (points: Point[], reply: string): Point[] =>
  withOriginalWords({ mode: 'ai', scope: 'website', readers: 0, points }, reply).points.map(({ place, ...p }) => ({ ...p, span: null, ...(place && { said: reply.slice(place.start, place.end).trim() }) }))

/** The server only sees hidden contact details. Put the client's real words back for the user. */
export function withOriginalWords(review: Review, original: string): Review {
  return {
    ...review,
    points: review.points.map(p => {
      if (!p.span || !p.quote) return p
      const quote = original.slice(p.span.start, p.span.end), other = p.also && original.slice(p.also.span.start, p.also.span.end)
      if (quote === p.quote && other === p.also?.quote) return p
      const question = p.question?.replace(p.quote, () => quote) ?? null
      return { ...p, quote, question: p.also ? question?.replace(p.also.quote, () => other!) ?? null : question, ...(p.also && { also: { ...p.also, quote: other! } }) }
    }),
  }
}

export async function requestReview(message: string, onStep: (s: Step) => void, signal?: AbortSignal, anyway = false): Promise<Review> {
  let response: Response
  try {
    response = await fetch('/api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, anyway }), signal })
  } catch { throw new RequestError('offline') }
  if (response.status === 429) throw new RequestError('rate_limited')
  if (response.status === 400) throw new RequestError((await response.json().catch(() => null))?.error ?? 'bad_request')
  if (!response.ok || !response.body) throw new RequestError('server')

  let rest = ''
  let review: Review | null = null
  const read = (line: string) => {
    if (!line.trim()) return
    const data = JSON.parse(line)
    if (data.type === 'step') onStep(data)
    if (data.type === 'review') review = data.review
  }
  try {
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      const lines = (rest + (value ?? '')).split('\n')
      rest = lines.pop()!
      lines.forEach(read)
      if (done) break
    }
    read(rest)
  } catch { throw new RequestError('offline') }
  if (!review) throw new RequestError('server')
  return review
}
