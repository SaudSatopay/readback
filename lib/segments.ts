import type { Point } from './types'

export interface Segment { text: string; start: number; point: Point | null }

/** Cuts the message at every quote. Where two overlap, the shorter one shows, so a vague word stands out inside a clear phrase. For the same words, confirmed wins. */
export function segments(message: string, points: Point[]): Segment[] {
  const marked = points.filter(p => p.span)
  const cuts = [...new Set([0, message.length, ...marked.flatMap(p => [p.span!.start, p.span!.end])])].sort((a, b) => a - b)
  const size = (p: Point) => p.span!.end - p.span!.start
  const weight = (p: Point) => (p.label === 'confirmed' ? 0 : 1)

  const out: Segment[] = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]]
    const [point = null] = marked.filter(p => p.span!.start <= start && p.span!.end >= end).sort((a, b) => size(a) - size(b) || weight(a) - weight(b))
    out.push({ text: message.slice(start, end), start, point })
  }
  return out
}
