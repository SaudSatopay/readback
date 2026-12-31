import { z } from 'zod'
import { AiError } from '@/lib/ai/client'
import { MAX_LENGTH } from '@/lib/limits'
import { readReply } from '@/lib/reply'

export const maxDuration = 60

const Body = z.object({
  reply: z.string().trim().min(2).max(MAX_LENGTH),
  asked: z.array(z.object({ id: z.string().max(40), text: z.string().max(1000) })).max(12),
})

/** Reads the client's answer to our questions and returns the points it settles. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'bad_request' }, { status: 400 })
  try {
    return Response.json({ points: await readReply(body.data.reply, body.data.asked, AbortSignal.any([request.signal, AbortSignal.timeout(45_000)])) })
  } catch (error) {
    if (!(error instanceof AiError)) console.error('reply failed:', error instanceof Error ? error.name : 'unknown')
    return Response.json({ error: 'ai_failed' }, { status: 502 })
  }
}
