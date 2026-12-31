import { contradicted, COUNT, mentions, sentenceAt, sentenceSpan, undercut } from './context'
import { decision as rules } from './decisions'
import { locateQuote, trimEnd } from './match'
import { listMisfit } from './pages'
import { wrote } from './say'
import type { DecisionId, Label, Reading, Span, Verdict } from './types'
import { findVague } from './vague'

export interface Labelled { label: Label; quote: string | null; span: Span | null; rule: string; /** Replaces the usual question when we can ask something sharper. */ question?: string }

const NEEDED = 3
const MANY = ['No', 'Only one', 'Only two', 'Three', 'Four', 'Five']
const TOTAL = ['zero', 'one', 'two', 'three', 'four', 'five']

const RANGE = [
  `${COUNT}\\s*(?:-|–|—|/|to|or)\\s*${COUNT}`, `between\\s+${COUNT}\\s+and\\s+${COUNT}`, `${COUNT}\\s*\\+`,
  `(?:about|around|approx\\.?|approximately|roughly|nearly|almost|maybe|perhaps|probably|possibly|up to|at least|at most|minimum|maximum|max|min|under|over|more than|less than|fewer than|~)\\s*(?:of\\s*)?${COUNT}`,
].join('|')
const PLAIN = new RegExp(`(?<![\\w-])(?:${RANGE})(?!\\w)|(?<![\\w-])${COUNT}\\b[^.\\d]{0,20}\\b(?:or more|or less|or so|minimum|maximum|max|min|at least|at most|maybe|plus)\\b`, 'i')
const BEFORE_A_UNIT = new RegExp(`(?<![\\w-])(?:${RANGE})[\\s-]*(?:working |business )?(?:day|week|month)s?\\b`, 'i')

/** True when a quote gives a range, such as "5–10 pages", where we need one answer. */
export function isRange(decision: DecisionId, quote: string): boolean {
  if (decision === 'pages' || decision === 'revisions') return PLAIN.test(quote)
  if (decision === 'deadline') return BEFORE_A_UNIT.test(quote)
  return false
}

/** False when a quote never mentions the subject, such as "no online orders" for payments. Code decides this, whatever the AI says. */
export const onSubject = (id: DecisionId, quote: string) => rules(id)?.about?.test(quote) ?? true

/**
 * A quote with the heading in front of it: "Photos - we have around 200 on the phone", "Photos? We have plenty",
 * or with the words it points back to: "The photos I already told you, take them from my phone".
 */
export function leadIn(message: string, at: Span): string {
  const own = sentenceSpan(message, at), quote = message.slice(at.start, at.end), inside = message.slice(own.start, at.start)
  const heading = /^\W*(?:[\p{L}'’]+\s*){1,3}[:?–-]\s*$/u.test(inside) ? inside : message.slice(0, own.start).match(/(?:^|[.!?\n])\s*((?:[\p{L}'’]+ ?){1,3}[:?–-])\s*$/u)?.[1] ?? ''
  const back = /,\s*$/.test(inside) && /\b(?:them|those|these|they|it)\b/i.test(quote) ? inside.split(/[.!?;]/).at(-1)! : ''
  return `${heading} ${back}${quote}`
}

const quoted = (readings: Reading[], message: string) =>
  readings.flatMap(r => {
    const at = r.quote ? locateQuote(message, r.quote) : null
    if (!at || !onSubject(r.decision, leadIn(message, at))) return []
    // "Finished" often has two conditions, so show the client's whole sentence when it isn't too long.
    const whole = r.decision === 'finished_when' ? sentenceSpan(message, at) : at
    const span = trimEnd(message, whole.end - whole.start <= 200 ? whole : at)
    return [{ answer: r.answer, quote: message.slice(span.start, span.end), span }]
  })

/** The unclear words themselves, without the rest of the sentence around them. */
function tight(decision: DecisionId, message: string, span: Span): Span {
  const inside = (x: Span) => x.start >= span.start && x.end <= span.end
  const words = mentions(decision, message).map(m => m.span).find(inside)
  return words ?? (decision === 'deadline' ? findVague(message).find(v => v.about === 'time' && inside(v.span))?.span : undefined) ?? span
}

/** Two readers can count the days to one date, or the pages in one list, differently. The same words mean the same thing. */
function sameAnswers(decision: DecisionId, found: { answer: string; quote: string; span: Span }[]) {
  const together = found.every(f => f.span.start < found[0].span.end && f.span.end > found[0].span.start)
  if (decision === 'deadline' || (decision === 'pages' && found.every(f => /,|\band\b/i.test(f.quote)))) return together
  return new Set(found.map(f => f.answer)).size === 1
}

/** The other answers that readers drew from the very words of the best quote. The check judges each of them. */
export function otherReadings(readings: Reading[], message: string): string[] {
  const best = pickQuote(readings, message), found = quoted(readings, message)
  const span = best && found.find(f => f.quote === best.quote)?.span
  return span ? [...new Set(found.filter(f => f.answer !== best.answer && f.span.start < span.end && f.span.end > span.start).map(f => f.answer))] : []
}

/** The fullest found quote from the largest group of matching answers. This is what gets checked and shown. */
export function pickQuote(readings: Reading[], message: string): { answer: string; quote: string } | null {
  const found = quoted(readings, message)
  if (!found.length) return null
  const size = (answer: string) => found.filter(f => f.answer === answer).length
  const [best] = [...found].sort((a, b) => size(b.answer) - size(a.answer) || b.quote.length - a.quote.length)
  return { answer: best.answer, quote: best.quote }
}

/**
 * Sets the label for one decision. Only the client's own words can confirm it.
 * Agreement between readers never raises a label. It only chooses which question to ask.
 */
export function labelDecision(readings: Reading[], message: string, verdict: Verdict, needed = NEEDED): Labelled {
  const found = quoted(readings, message)
  const decision = readings[0]?.decision
  const total = TOTAL[readings.length] ?? String(readings.length)

  const split = new Set(found.map(f => f.answer)).size > 1
  if (!found.length || (verdict === 'unrelated' && !(split && decision !== 'finished_when' && rules(decision!)?.about))) {
    // The readers may skip a phrase such as "5–10 pages" because it gives no single answer. It still shows the client raised it.
    const hint = decision && mentions(decision, message).find(m => !m.other)
    if (hint) return { label: 'unclear', quote: hint.quote, span: hint.span, rule: 'The client mentions this, but gives no single clear answer' }
    const elsewhere = found.length || readings.some(r => r.quote && locateQuote(message, r.quote))
    const why = elsewhere ? 'The quote is about something else' : 'No reader could quote the client'
    const agree = readings.length > 0 && new Set(readings.map(r => r.answer)).size === 1
    return agree
      ? { label: 'assumed', quote: null, span: null, rule: `${why}, yet all ${total} gave the same answer` }
      : { label: 'open', quote: null, span: null, rule: `${why}, and the answers differ` }
  }

  const { quote } = pickQuote(readings, message)!
  const span = found.find(f => f.quote === quote)!.span
  const unclear = (rule: string, from = span): Labelled => {
    const at = tight(readings[0].decision, message, from)
    return { label: 'unclear', quote: message.slice(at.start, at.end), span: at, rule }
  }
  const range = found.find(f => isRange(readings[0].decision, f.quote))
  // The words are about this point, but the readers drew opposite conclusions, and the check rejected one of them.
  if (verdict === 'unrelated') return unclear('Readers took the client’s words in different ways')

  if (range) return unclear('The client gave a range, not one answer', range.span)
  if (verdict === 'failed') return unclear('The check failed, so we treat this as unclear')
  if (!sameAnswers(readings[0].decision, found)) return unclear('Readers took the client’s words in different ways')
  if (decision === 'deadline' && /\?\s*$/.test(sentenceAt(message, span))) return unclear('The client asks if this is possible, so it isn’t agreed yet')
  if (contradicted(readings[0].decision, message, span)) return unclear('The message says more than one thing about this')
  if (found[0].answer !== 'no' && undercut(message, span)) return unclear('The words around the quote take it back or soften it')
  const misfit = decision === 'pages' ? listMisfit(sentenceAt(message, span)) : null
  if (misfit) {
    const { said, names } = misfit
    return { ...unclear('The number of pages doesn’t match the list'), question: wrote(said.words, said.count > names.length ? `That names ${names.length} pages. Which others do you need?` : `That names ${names.length} pages, not ${said.count}. Which ones do you need?`) }
  }
  if (found.length < needed) return unclear(`${MANY[found.length]} of ${total} readers could quote the client`)
  if (verdict === 'partly') return unclear('The client’s words only partly answer this')
  return { label: 'confirmed', quote, span, rule: `${MANY[found.length]} of ${total} readers quoted the client, and the check agreed` }
}
