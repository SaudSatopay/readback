import type { Point } from './types'

export interface Segment { text: string; start: number; point: Point | null }

/** Cuts the message at every quote. Where two overlap, the shorter one shows, so a vague word stands out inside a clear phrase. For the same words, confirmed wins. */
export function segments(message: string, points: Point[]): Segment[] {
  const marked = points.flatMap(point => [point.span, point.also?.span].flatMap(span => (span ? [{ point, span }] : [])))
  const cuts = [...new Set([0, message.length, ...marked.flatMap(m => [m.span.start, m.span.end])])].sort((a, b) => a - b)
  const size = ({ span }: typeof marked[number]) => span.end - span.start
  const weight = ({ point }: typeof marked[number]) => (point.label === 'confirmed' ? 0 : 1)

  const out: Segment[] = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]]
    const [mark] = marked.filter(m => m.span.start <= start && m.span.end >= end).sort((a, b) => size(a) - size(b) || weight(a) - weight(b))
    out.push({ text: message.slice(start, end), start, point: mark?.point ?? null })
  }
  return out
}
