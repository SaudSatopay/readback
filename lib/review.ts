import { checkQuotes, type Item } from './ai/check'
import { AiError } from './ai/client'
import { extractStated, type Stated } from './ai/extract'
import { readAll } from './ai/readers'
import { DECISIONS } from './decisions'
import { labelDecision, pickQuote } from './label'
import { sentenceAt, undercut } from './context'
import { mask } from './mask'
import { findQuote } from './match'
import { decisionPoint, withVagueWords } from './points'
import { ownWords } from './quoted'
import { rulesOnly } from './rules-only'
import type { Point, Reading, Review, Span, Verdict } from './types'

export interface Step { type: 'step'; step: 'reading' | 'checking'; done: number; total: number }

const LIMIT_MS = 45_000
const READERS = 5
/** The readers matter more than the extra details, so they never wait for them long. */
const EXTRACT_MS = 22_000

interface Found { id: string; category: Point['category']; title: string; quote: string; span: Span }

const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'on', 'in', 'by'])
const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))

/** Keeps a title only when every word and number in it comes from the client's message. */
function groundedTitle(title: string, quote: string, message: string) {
  const said = new Set(wordsOf(message))
  return !title.includes('•') && wordsOf(title).every(w => SMALL.has(w) || said.has(w)) ? title : quote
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

function statedPoint(f: Found, verdict: Verdict, message: string): Point {
  const taken = undercut(message, f.span)
  const settled = verdict === 'settles' && !taken
  return {
    id: f.id, kind: 'stated', title: f.title, label: settled ? 'confirmed' : 'unclear', category: f.category,
    quote: f.quote, span: f.span, answers: [], question: settled ? null : `You wrote “${f.quote}”. What exactly do you need here?`,
    trace: { quoted: 1, total: 1, verdict, rule: verdict === 'failed' ? 'The check failed, so we treat this as unclear'
      : taken ? 'The words around the quote take it back or soften it' : settled ? 'The client states this, and the check agreed' : 'The client’s words leave room for doubt' },
  }
}

async function withAi(message: string, onStep: (s: Step) => void, signal: AbortSignal, anyway: boolean): Promise<Review> {
  onStep({ type: 'step', step: 'reading', done: 0, total: READERS })
  const [readings, stated] = await Promise.all([
    readAll(message, done => onStep({ type: 'step', step: 'reading', done, total: READERS }), signal),
    Promise.race([extractStated(message, signal).catch(() => null), new Promise<null>(done => setTimeout(done, EXTRACT_MS, null))]),
  ])
  const readers = new Set(readings.map(r => r.reader)).size
  if (stated?.scope === 'not_a_request' && !anyway) return { mode: 'ai', scope: 'not_a_request', readers, points: [] }

  const of = (id: string): Reading[] => readings.filter(r => r.decision === id)
  const found = locate(stated?.items ?? [], message)
  const items: Item[] = [
    ...DECISIONS.flatMap(d => {
      const pick = pickQuote(of(d.id), message)
      if (!pick) return []
      const sentence = sentenceAt(message, findQuote(message, pick.quote)!).slice(0, 400)
      return [{ id: d.id, question: d.check ?? d.reader, answer: d.check ? 'yes' : d.show(pick.answer), quote: pick.quote, sentence }]
    }),
    ...found.map(f => ({ id: f.id, question: `Does the client ask for this: ${f.title}?`, answer: 'yes', quote: f.quote, sentence: sentenceAt(message, f.span).slice(0, 400) })),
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
    mode: 'ai', scope: stated?.scope === 'other' ? 'other' : 'website', readers,
    points: withVagueWords([...decisions, ...extra.map(f => statedPoint(f, verdicts[f.id] ?? 'failed', message))], message),
    ...(failed.length && { failed }),
  }
}

/** Reviews one message. Never fails because of the AI: after an error or 45 seconds it uses simple rules. */
export async function runReview(message: string, onStep: (s: Step) => void, left?: AbortSignal, anyway = false): Promise<Review> {
  const hidden = mask(message)
  const safe = ownWords(hidden)
  const older = safe !== hidden && { older: true }
  const stop = new AbortController()
  left?.addEventListener('abort', () => stop.abort(), { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLong = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new AiError('45 seconds')), LIMIT_MS) })
  try {
    return { ...await Promise.race([withAi(safe, onStep, stop.signal, anyway), tooLong]), ...older }
  } catch (error) {
    if (!(error instanceof AiError)) console.error('review failed:', error instanceof Error ? error.name : 'unknown')
    return { ...rulesOnly(safe), ...older }
  } finally {
    clearTimeout(timer)
    stop.abort()
  }
}
