import { checkMessage, tooBig } from '@/lib/limits'
import { runReview } from '@/lib/review'

export const maxDuration = 60

/** Reads one message and streams progress, then the review, as one JSON object per line. */
export async function POST(request: Request) {
  if (tooBig(request)) return Response.json({ error: 'too_long' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const error = checkMessage(body?.message)
  if (error) return Response.json({ error }, { status: 400 })

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (line: unknown) => {
        // The visitor may have closed the page.
        try { controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)) } catch {}
      }
      const review = await runReview(body.message, send, request.signal, body.anyway === true)
      send({ type: 'review', review })
      try { controller.close() } catch {}
    },
  })
  return new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  })
}
