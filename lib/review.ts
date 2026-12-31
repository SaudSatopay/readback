import { checkQuotes, type Item } from './ai/check'
import { AiError } from './ai/client'
import { extractStated, type Stated } from './ai/extract'
import { readAll } from './ai/readers'
import { DECISIONS } from './decisions'
import { labelDecision, onSubject, pickQuote } from './label'
import { sentenceAt, undercut } from './context'
import { mask } from './mask'
import { findQuote, locateQuote, trimEnd } from './match'
import { decisionPoint, withVagueWords } from './points'
import { ownWords } from './quoted'
import { rulesOnly } from './rules-only'
import { wrote } from './say'
import { findVague } from './vague'
import type { Point, Reading, Review, Span, Verdict } from './types'

export interface Step { type: 'step'; step: 'reading' | 'checking'; done: number; total: number }

const LIMIT_MS = 45_000
const READERS = 5
/** The readers matter more than the extra details, so they never wait for them long. */
const EXTRACT_MS = 22_000

interface Found { id: string; category: Point['category']; title: string; quote: string; span: Span }

/** Small words and plain headings, which add nothing the client didn't say. */
const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'on', 'in', 'by',
  'page', 'pages', 'list', 'budget', 'form', 'field', 'detail', 'technology', 'platform', 'content', 'domain', 'hosting', 'language', 'feature', 'file'])
const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))

/** Keeps a title only when every word and number in it comes from the client's message. */
function groundedTitle(title: string, quote: string, message: string) {
  const said = new Set(wordsOf(message))
  return !title.includes('•') && wordsOf(title).every(w => SMALL.has(w) || said.has(w)) ? title : quote
}

function locate(items: Stated['items'], message: string): Found[] {
  const seen: Span[] = []
  return items.flatMap((item, i) => {
    const at = locateQuote(message, item.quote)
    const span = at && trimEnd(message, at)
    if (!span || seen.some(s => same(s, span))) return []
    seen.push(span)
    const quote = message.slice(span.start, span.end)
    return [{ id: `stated-${i}`, category: item.category, title: groundedTitle(item.text, quote, message), quote, span }]
  }).slice(0, 12)
}

const overlaps = (a: Span, b: Span) => a.start < b.end && a.end > b.start
const INEXACT = /\b(?:about|around|approx\w*|roughly|nearly|almost|maybe|perhaps|probably|possibly|ideally|hopefully|preferably|not sure|might|or so|some kind)\b/i

/** Two spans are the same point when they share most of the longer one. */
function same(a: Span, b: Span) {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start)
  return shared >= 0.6 * Math.max(a.end - a.start, b.end - b.start)
}

/** Words that say nothing about what to build, once the unclear part of a quote is gone. */
const FILLER = /^(?:an?|the|of|and|or|for|with|to|on|in|by|it|is|be|we|i|you|my|our|us|me|this|that|as|so|very|really|please|want|wants|need|needs|would|like|make|build|create|design|get|looking|should|must|new|nice|web|site|website|websites|page|pages|online|business|company)$/i

/** False when a quote only repeats words we already treat as unclear, as in "make it modern". */
function saysMore(message: string, span: Span, doubted: Span[]) {
  const inside = doubted.filter(d => d.start < span.end && d.end > span.start)
  if (!inside.length) return true
  const rest = [...message.slice(span.start, span.end)].map((c, i) => (inside.some(d => span.start + i >= d.start && span.start + i < d.end) ? ' ' : c)).join('')
  const left = (rest.match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !FILLER.test(w))
  // One leftover word beside an unclear decision, such as "for my bakery", is about the client, not the job.
  return left.length > (message.slice(span.start, span.end).match(/\bfor (?:my|our|a|the)\b/i) ? 1 : 0)
}

/** "I want a new portfolio website" is the whole job, so asking about it helps nobody. */
const wholeJob = (quote: string) => /\b(?:web\s?site|web\s?page|online (?:store|shop)|site)\b/i.test(quote) && !/\d/.test(quote) && quote.split(/\s+/).length <= 8

function statedPoint(f: Found, verdict: Verdict, message: string, shaky: boolean): Point {
  const taken = undercut(message, f.span)
  const settled = verdict === 'settles' && !taken && !shaky
  return {
    id: f.id, kind: 'stated', title: f.title, label: settled ? 'confirmed' : 'unclear', category: f.category,
    quote: f.quote, span: f.span, answers: [], question: settled ? null : wrote(f.quote, 'Could you say more about this?'),
    trace: { quoted: 1, total: 1, verdict, rule: verdict === 'failed' ? 'The check failed, so we treat this as unclear'
      : taken ? 'The words around the quote take it back or soften it' : shaky ? 'The quote has words that can mean different things' : settled ? 'The client states this, and the check agreed' : 'The client’s words leave room for doubt' },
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
      return [{ id: d.id, question: d.check(pick.answer), answer: 'yes', quote: pick.quote, sentence }]
    }),
    ...found.map(f => ({ id: f.id, question: `Does the client ask for this: ${f.title}?`, answer: 'yes', quote: f.quote, sentence: sentenceAt(message, f.span).slice(0, 400) })),
  ]
  onStep({ type: 'step', step: 'checking', done: 0, total: 1 })
  const verdicts = await checkQuotes(items, signal)
  onStep({ type: 'step', step: 'checking', done: 1, total: 1 })

  const decisions = DECISIONS.map(d => {
    const verdict = verdicts[d.id] ?? 'failed'
    const quoted = of(d.id).filter(r => r.quote && onSubject(d.id, r.quote) && locateQuote(message, r.quote)).length
    return decisionPoint(d, of(d.id), labelDecision(of(d.id), message, verdict), verdict, quoted)
  })
  // The nine decisions already cover these words, so the brief doesn't say them twice.
  const vague = findVague(message).map(v => v.span)
  const doubted = [...decisions.filter(p => p.label === 'unclear' && p.span).map(p => p.span!), ...vague]
  const extra = found.filter(f =>
    !decisions.some(p => p.span && (f.category === 'date' ? overlaps(p.span, f.span) : p.label === 'confirmed' && same(p.span, f.span))) && saysMore(message, f.span, doubted))
  const shaky = (f: Found) => INEXACT.test(f.quote) || doubted.some(d => overlaps(d, f.span))

  const failed: Review['failed'] = []
  if (!stated) failed.push('extract')
  if (items.length && Object.values(verdicts).every(v => v === 'failed')) failed.push('check')
  return {
    mode: 'ai', scope: stated?.scope === 'other' ? 'other' : 'website', readers,
    points: withVagueWords([...decisions, ...extra.map(f => statedPoint(f, verdicts[f.id] ?? 'failed', message, shaky(f))).filter(p => p.label === 'confirmed' || !wholeJob(p.quote!))], message),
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
