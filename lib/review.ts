import { checkQuotes, type Item } from './ai/check'
import { AiError } from './ai/client'
import { markClashes } from './clash'
import { extractStated } from './ai/extract'
import { readAll } from './ai/readers'
import { DECISIONS } from './decisions'
import { labelDecision, leadIn, onSubject, otherReadings, pickQuote } from './label'
import { listed } from './listed'
import { OTHER_DATE, sentenceAt } from './context'
import { mask } from './mask'
import { wrote } from './say'
import { findQuote, locateQuote } from './match'
import { askedOpenly, decisionPoint, withVagueWords } from './points'
import { ownWords } from './quoted'
import { rulesOnly } from './rules-only'
import { aboutPrice, covered, elsewhere, INEXACT, locate, narrow, onlyTheJob, overlaps, same, statedPoint, theirQuestion, wholeJob, wishPoint, type Found } from './stated'
import { findVague } from './vague'
import type { Reading, Review, Span, Verdict } from './types'

export interface Step { type: 'step'; step: 'reading' | 'checking'; done: number; total: number }

const LIMIT_MS = 45_000
const READERS = 5
/** The readers matter more than the extra details, so they never wait for them long. */
const EXTRACT_MS = 22_000

/** "Before our opening", "by Diwali", "in time for the fair". */
const BEFORE = /\b(?:before|by|in time for|ahead of|se pehle)\b/i

/** Words that say nothing about what to build, once the unclear part of a quote is gone. */
const FILLER = /^(?:an?|the|of|and|or|for|with|to|on|in|by|it|is|be|we|i|you|my|our|us|me|this|that|as|so|very|really|please|want|wants|need|needs|would|like|make|build|create|design|get|looking|should|must|new|nice|web|site|website|websites|page|pages|online|business|company|look|looks|looking|feel|style|theme|vibe|aesthetic|not|template|generic|earthy|warm|cosy|cozy|bold|fresh|luxury|luxurious|rustic|playful|calm|fun|unique|different)$/i

/** False when a quote only repeats words we already treat as unclear, as in "make it modern". */
function saysMore(message: string, span: Span, doubted: Span[]) {
  const inside = doubted.filter(d => d.start < span.end && d.end > span.start)
  if (!inside.length) return true
  const rest = [...message.slice(span.start, span.end)].map((c, i) => (inside.some(d => span.start + i >= d.start && span.start + i < d.end) ? ' ' : c)).join('')
  const left = (rest.match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !FILLER.test(w))
  // One leftover word beside an unclear decision, such as "for my bakery", is about the client, not the job.
  return left.length > (message.slice(span.start, span.end).match(/\bfor (?:my|our|a|the)\b/i) ? 1 : 0)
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
  const named = locate(stated?.items ?? [], message), fromLists = listed(message, named), found: Found[] = [...named, ...fromLists]
  const items: Item[] = [
    ...DECISIONS.flatMap(d => {
      const pick = pickQuote(of(d.id), message)
      if (!pick) return []
      const sentence = sentenceAt(message, findQuote(message, pick.quote)!).slice(0, 400)
      const item = { id: d.id, question: d.check(pick.answer), answer: 'yes', quote: pick.quote, sentence }
      // "200 on the phone, you can pick": some readers hear that the client has the photos, some that the builder finds them.
      return [item, ...(d.answers === 'number' ? [] : otherReadings(of(d.id), message).filter(a => d.check(a) !== item.question).map(a => ({ ...item, id: `${d.id}~${a}`, question: d.check(a) })))]
    }),
    ...found.map(f => ({ id: f.id, question: `Does the client ask for this: ${f.title}?`, answer: 'yes', quote: f.quote, sentence: fromLists.find(l => l.id === f.id)?.sentence ?? sentenceAt(message, f.span).slice(0, 400) })),
  ]
  onStep({ type: 'step', step: 'checking', done: 0, total: 1 })
  const verdicts = await checkQuotes(items, signal)
  onStep({ type: 'step', step: 'checking', done: 1, total: 1 })

  /** When the check accepts one reading of the same words and rejects every other, that reading is what the words mean. */
  const oneReading = (id: string): { verdict: Verdict; readings: Reading[] } => {
    const mine = of(id), verdict = verdicts[id] ?? 'failed', main = pickQuote(mine, message)?.answer
    const all = [[main, verdict], ...Object.entries(verdicts).filter(([k]) => k.startsWith(`${id}~`)).map(([k, v]) => [k.slice(id.length + 1), v])]
    const holds = all.filter(([, v]) => v === 'settles')
    if (all.length < 2 || holds.length !== 1 || all.some(([, v]) => v !== 'settles' && v !== 'unrelated')) return { verdict: all.length > 1 && verdict === 'settles' ? 'partly' : verdict, readings: mine }
    // Only readers who quoted those very words are corrected. Whoever quoted other words still counts against it.
    const at = locateQuote(message, pickQuote(mine, message)!.quote)!, here = (r: Reading) => { const x = r.quote ? locateQuote(message, r.quote) : null; return !!x && same(x, at) }
    return { verdict: 'settles', readings: mine.map(r => (here(r) ? { ...r, answer: holds[0][0]! } : r)) }
  }
  const decisions = askedOpenly(DECISIONS.map(d => {
    const { verdict, readings: heard } = oneReading(d.id)
    const quoted = of(d.id).filter(r => { const at = r.quote ? locateQuote(message, r.quote) : null; return at && onSubject(d.id, leadIn(message, at)) }).length
    return decisionPoint(d, heard, labelDecision(heard, message, verdict), verdict, quoted)
  }))
  // The ten decisions already cover these words, so the brief doesn't say them twice.
  const tastes = findVague(message)
  /**
   * What speaks against a detail in the same words: a vague word, or a decision about the same subject that is still unclear.
   * What "finished" means often quotes a whole sentence, which says nothing against the details inside it.
   */
  const doubts = (f: Found) => [...decisions.filter(p => p.label === 'unclear' && p.span && p.id !== 'finished_when' && !elsewhere(f, p.id)).map(p => p.span!), ...tastes.map(v => v.span)]
  // A maybe and a question to the user are not requirements.
  const wishes = locate((stated?.wishes ?? []).map(w => ({ ...w, category: 'feature' as const })), message, 'wish').filter(f => !covered(f, decisions))
  const asked = locate((stated?.asked ?? []).map(w => ({ ...w, category: 'constraint' as const })), message, 'asked').filter(f => !wishes.some(w => same(w.span, f.span)))
  // "Diwali orders start soon, so before that" says more about the deadline than "asap" does.
  const deadline = decisions.find(p => p.id === 'deadline')!, rush = tastes.filter(v => v.about === 'time').map(v => v.word.toLowerCase())
  const hurry = deadline.label !== 'confirmed' && rush.length > 0 && (!deadline.quote || rush.includes(deadline.quote.toLowerCase()))
  const occasion = hurry ? found.find(f => f.category === 'date' && ['settles', 'partly'].includes(verdicts[f.id]) && BEFORE.test(f.quote) && !OTHER_DATE.test(f.quote)) : undefined
  if (occasion) Object.assign(deadline, { label: 'unclear', quote: occasion.quote, span: occasion.span, question: wrote(occasion.quote, 'What date do you need this by?'), trace: { ...deadline.trace!, rule: 'The client names an occasion, but no date' } })
  const extra = found.filter(f => f !== occasion && !onlyTheJob(f.quote) && !covered(f, decisions) && !wishes.some(w => same(w.span, f.span)) && !(aboutPrice(f) && asked.some(a => overlaps(a.span, f.span)))).map((f): Found => {
    // It shares its sentence with a settled point or a question, or stands beside a vague word: "a clean website with a booking calendar".
    const beside = decisions.some(p => p.span && same(p.span, f.span)) || asked.some(a => same(a.span, f.span)), doubted = doubts(f), own = beside || doubted.some(d => overlaps(d, f.span)) ? narrow(f, message, beside) : null
    if (!own || beside) return own ?? f
    return !doubted.some(d => overlaps(d, own.span)) && !saysMore(message, f.span, [...doubted, own.span]) ? own : f
  }).filter(f => saysMore(message, f.span, doubts(f)))
  const shaky = (f: Found) => INEXACT.test(f.quote) || doubts(f).some(d => overlaps(d, f.span))

  const failed: Review['failed'] = [], other = stated?.scope === 'other'
  if (!stated) failed.push('extract')
  if (items.length && Object.values(verdicts).every(v => v === 'failed')) failed.push('check')
  return {
    mode: 'ai', scope: other ? 'other' : 'website', readers,
    points: withVagueWords(markClashes([...decisions.filter(p => !other || (p.label !== 'assumed' && p.label !== 'open') || !DECISIONS.find(d => d.id === p.id)!.web), ...extra.map(f => statedPoint(f, verdicts[f.id] ?? 'failed', message, shaky(f))).filter(p => p.label === 'confirmed' || (!wholeJob(p.quote!) && !fromLists.some(l => l.id === p.id))),
      ...wishes.map(wishPoint), ...asked.map(theirQuestion)], message), message),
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
