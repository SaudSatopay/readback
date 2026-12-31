import { contradicted, COUNT, undercut } from './context'
import { findQuote } from './match'
import type { DecisionId, Label, Reading, Span, Verdict } from './types'

export interface Labelled { label: Label; quote: string | null; span: Span | null; rule: string }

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

const quoted = (readings: Reading[], message: string) =>
  readings.flatMap(r => {
    const span = r.quote ? findQuote(message, r.quote) : null
    return span ? [{ answer: r.answer, quote: message.slice(span.start, span.end), span }] : []
  })

/** Two readers can count the days to one date differently. The same words mean the same date. */
function sameAnswers(decision: DecisionId, found: { answer: string; span: Span }[]) {
  if (decision === 'deadline') return found.every(f => f.span.start < found[0].span.end && f.span.end > found[0].span.start)
  return new Set(found.map(f => f.answer)).size === 1
}

/** The shortest found quote from the largest group of matching answers. This is what gets checked. */
export function pickQuote(readings: Reading[], message: string): { answer: string; quote: string } | null {
  const found = quoted(readings, message)
  if (!found.length) return null
  const size = (answer: string) => found.filter(f => f.answer === answer).length
  const [best] = [...found].sort((a, b) => size(b.answer) - size(a.answer) || a.quote.length - b.quote.length)
  return { answer: best.answer, quote: best.quote }
}

/**
 * Sets the label for one decision. Only the client's own words can confirm it.
 * Agreement between readers never raises a label. It only chooses which question to ask.
 */
export function labelDecision(readings: Reading[], message: string, verdict: Verdict): Labelled {
  const found = quoted(readings, message)
  const total = TOTAL[readings.length] ?? String(readings.length)

  if (!found.length || verdict === 'unrelated') {
    const why = found.length ? 'The quote is about something else' : 'No reader could quote the client'
    const agree = readings.length > 0 && new Set(readings.map(r => r.answer)).size === 1
    return agree
      ? { label: 'assumed', quote: null, span: null, rule: `${why}, yet all ${total} gave the same answer` }
      : { label: 'open', quote: null, span: null, rule: `${why}, and the answers differ` }
  }

  const { quote } = pickQuote(readings, message)!
  const span = found.find(f => f.quote === quote)!.span
  const unclear = (rule: string): Labelled => ({ label: 'unclear', quote, span, rule })
  const range = found.find(f => isRange(readings[0].decision, f.quote))

  if (range) return { label: 'unclear', quote: range.quote, span: range.span, rule: 'The client gave a range, not one answer' }
  if (verdict === 'failed') return unclear('The check failed, so we treat this as unclear')
  if (!sameAnswers(readings[0].decision, found)) return unclear('Readers took the client’s words in different ways')
  if (contradicted(readings[0].decision, message, span)) return unclear('The message says more than one thing about this')
  if (found[0].answer !== 'no' && undercut(message, span)) return unclear('The words around the quote take it back or soften it')
  if (found.length < NEEDED) return unclear(`${MANY[found.length]} of ${total} readers could quote the client`)
  if (verdict === 'partly') return unclear('The client’s words only partly answer this')
  return { label: 'confirmed', quote, span, rule: `${MANY[found.length]} of ${total} readers quoted the client, and the check agreed` }
}
