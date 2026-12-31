import { findQuote } from './match'
import type { DecisionId, Label, Reading, Span, Verdict } from './types'

export interface Labelled { label: Label; quote: string | null; span: Span | null; rule: string }

const NEEDED = 3
const COUNT = ['No', 'Only one', 'Only two', 'Three', 'Four', 'Five']
const TOTAL = ['zero', 'one', 'two', 'three', 'four', 'five']

const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)'
const RANGE = `(?:${NUMBER}\\s*(?:-|–|—|to|or)\\s*${NUMBER}|(?:about|around|approx\\.?|approximately|roughly|nearly|almost|up to|at least|at most|minimum|maximum|max|min|under|over|more than|less than|fewer than|~)\\s*(?:of\\s*)?${NUMBER}|${NUMBER}\\s*\\+)`
const PLAIN = new RegExp(`(?<![\\w-])${RANGE}(?!\\w)`, 'i')
const BEFORE_A_UNIT = new RegExp(`(?<![\\w-])${RANGE}[\\s-]*(?:working |business )?(?:day|week|month)s?\\b`, 'i')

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
  if (new Set(found.map(f => f.answer)).size > 1) return unclear('Readers took the client’s words in different ways')
  if (found.length < NEEDED) return unclear(`${COUNT[found.length]} of ${total} readers could quote the client`)
  if (verdict === 'partly') return unclear('The client’s words only partly answer this')
  return { label: 'confirmed', quote, span, rule: `${COUNT[found.length]} of ${total} readers quoted the client, and the check agreed` }
}
