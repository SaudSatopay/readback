export const MIN_LENGTH = 20
export const MAX_LENGTH = 6000
export type InputError = 'too_short' | 'too_long' | 'bad_request'

export function checkMessage(message: unknown): InputError | null {
  if (typeof message !== 'string') return 'bad_request'
  if (message.trim().length < MIN_LENGTH) return 'too_short'
  return message.length > MAX_LENGTH ? 'too_long' : null
}

/** Refuses a huge body before reading it. Six thousand characters never need this much room. */
export const tooBig = (request: Request) => Number(request.headers.get('content-length') ?? 0) > 64_000
