import { checkQuotes, type Item } from './ai/check'
import { AiError } from './ai/client'
import { extractStated, type Stated } from './ai/extract'
import { readAll } from './ai/readers'
import { DECISIONS } from './decisions'
import { labelDecision, pickQuote } from './label'
import { mask } from './mask'
import { findQuote } from './match'
import { decisionPoint, withVagueWords } from './points'
import { rulesOnly } from './rules-only'
import type { Point, Reading, Review, Span, Verdict } from './types'

export interface Step { type: 'step'; step: 'reading' | 'checking'; done: number; total: number }

const LIMIT_MS = 45_000
const READERS = 5

interface Found { id: string; category: Point['category']; title: string; quote: string; span: Span }

/** Keeps a title only when every longer word in it comes from the message. */
function groundedTitle(title: string, quote: string, message: string) {
  const has = message.toLowerCase()
  return (title.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).every(w => has.includes(w)) ? title : quote
}

function locate(items: Stated['items'], message: string): Found[] {
  const seen: Span[] = []
  return items.flatMap((item, i) => {
    const span = findQuote(message, item.quote)
    if (!span || seen.some(s => same(s, span))) return []
    seen.push(span)
    const quote = message.slice(span.start, span.end)
    return [{ id: `stated-${i}`, category: item.category, title: groundedTitle(item.text, quote, message), quote, span }]
  }).slice(0, 12)
}

/** Two spans are the same point when they share most of the longer one. */
function same(a: Span, b: Span) {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start)
  return shared >= 0.6 * Math.max(a.end - a.start, b.end - b.start)
}

function statedPoint(f: Found, verdict: Verdict): Point {
  const settled = verdict === 'settles'
  return {
    id: f.id, kind: 'stated', title: f.title, label: settled ? 'confirmed' : 'unclear', category: f.category,
    quote: f.quote, span: f.span, answers: [], question: settled ? null : `You wrote “${f.quote}”. What exactly do you need here?`,
    trace: { quoted: 1, total: 1, verdict, rule: verdict === 'failed' ? 'The check failed, so we treat this as unclear'
      : settled ? 'The client states this, and the check agreed' : 'The client’s words leave room for doubt' },
  }
}

async function withAi(message: string, onStep: (s: Step) => void, signal: AbortSignal): Promise<Review> {
  onStep({ type: 'step', step: 'reading', done: 0, total: READERS })
  const [readings, stated] = await Promise.all([
    readAll(message, done => onStep({ type: 'step', step: 'reading', done, total: READERS }), signal),
    extractStated(message, signal).catch(() => null),
  ])
  const readers = new Set(readings.map(r => r.reader)).size
  if (stated?.scope === 'not_a_request') return { mode: 'ai', scope: 'not_a_request', readers, points: [] }

  const of = (id: string): Reading[] => readings.filter(r => r.decision === id)
  const found = locate(stated?.items ?? [], message)
  const items: Item[] = [
    ...DECISIONS.flatMap(d => {
      const pick = pickQuote(of(d.id), message)
      return pick ? [{ id: d.id, question: d.reader, ...pick }] : []
    }),
    ...found.map(f => ({ id: f.id, question: `Does the client ask for this: ${f.title}?`, answer: 'yes', quote: f.quote })),
  ]
  onStep({ type: 'step', step: 'checking', done: 0, total: 1 })
  const verdicts = await checkQuotes(items, signal)
  onStep({ type: 'step', step: 'checking', done: 1, total: 1 })

  const decisions = DECISIONS.map(d => {
    const verdict = verdicts[d.id] ?? 'failed'
    const quoted = of(d.id).filter(r => r.quote && findQuote(message, r.quote)).length
    return decisionPoint(d, of(d.id), labelDecision(of(d.id), message, verdict), verdict, quoted)
  })
  // The nine decisions already cover these words, so the brief doesn't say them twice.
  const extra = found.filter(f => !decisions.some(p => p.span && (p.label === 'confirmed' || f.category === 'date') && same(p.span, f.span)))

  const failed: Review['failed'] = []
  if (!stated) failed.push('extract')
  if (items.length && Object.values(verdicts).every(v => v === 'failed')) failed.push('check')
  return {
    mode: 'ai', scope: stated?.scope ?? 'website', readers,
    points: withVagueWords([...decisions, ...extra.map(f => statedPoint(f, verdicts[f.id] ?? 'failed'))], message),
    ...(failed.length && { failed }),
  }
}

/** Reviews one message. Never fails because of the AI: after an error or 45 seconds it uses simple rules. */
export async function runReview(message: string, onStep: (s: Step) => void, left?: AbortSignal): Promise<Review> {
  const safe = mask(message)
  const stop = new AbortController()
  left?.addEventListener('abort', () => stop.abort(), { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLong = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new AiError('45 seconds')), LIMIT_MS) })
  try {
    return await Promise.race([withAi(safe, onStep, stop.signal), tooLong])
  } catch (error) {
    if (!(error instanceof AiError)) console.error('review failed:', error instanceof Error ? error.name : 'unknown')
    return rulesOnly(safe)
  } finally {
    clearTimeout(timer)
    stop.abort()
  }
}
