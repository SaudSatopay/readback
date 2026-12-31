import { afterEach, expect, test, vi } from 'vitest'
import { requestReview, withOriginalWords } from '@/lib/request'
import type { Point, Review } from '@/lib/types'

const review: Review = { mode: 'ai', scope: 'website', readers: 5, points: [] }
const stream = (...chunks: string[]) => new Response(new ReadableStream({
  start(c) { chunks.forEach(x => c.enqueue(new TextEncoder().encode(x))); c.close() },
}))
const answer = (r: Response | Error) => vi.stubGlobal('fetch', vi.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))))
afterEach(() => { vi.unstubAllGlobals() })

test('reads steps and the review, even when a line arrives in pieces', async () => {
  const line = JSON.stringify({ type: 'review', review })
  answer(stream('{"type":"step","step":"reading","done":1,"to', 'tal":5}\n' + line.slice(0, 20), line.slice(20)))
  const steps: unknown[] = []
  expect(await requestReview('m', s => steps.push(s))).toEqual(review)
  expect(steps).toEqual([{ type: 'step', step: 'reading', done: 1, total: 5 }])
})
test.each([
  [new Response('{"error":"too_short"}', { status: 400 }), 'too_short'], [new Response('slow down', { status: 429 }), 'rate_limited'],
  [new Response('oops', { status: 500 }), 'server'], [new TypeError('network'), 'offline'], [stream('{"type":"step","step":"reading","done":1,"total":5}\n'), 'server'],
])('failure %#', async (response, code) => {
  answer(response)
  await expect(requestReview('m', () => {})).rejects.toMatchObject({ code })
})
test('hidden contact details come back as the client wrote them, on this device only', () => {
  const original = 'Call me on 98765 43210 for the logo'
  const quote = 'Call me on [phone•••••] for'
  const p = { id: 's', quote, span: { start: 0, end: 26 }, question: `You wrote “${quote}”. What?` } as Point
  expect(withOriginalWords({ ...review, points: [p] }, original).points[0]).toMatchObject({
    quote: 'Call me on 98765 43210 for', question: 'You wrote “Call me on 98765 43210 for”. What?',
  })
})
