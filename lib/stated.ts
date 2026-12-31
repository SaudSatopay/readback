/** Details the client stated that are not one of our decisions, such as a budget. Used for the first message and for later answers. */
import { undercut } from './context'
import { locateQuote, trimEnd } from './match'
import { wrote } from './say'
import type { Stated } from './ai/extract'
import type { Point, Span, Verdict } from './types'

export interface Found { id: string; category: Point['category']; title: string; quote: string; span: Span }

/** Small words and plain headings, which add nothing the client didn't say. */
const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'on', 'in', 'by',
  'page', 'pages', 'list', 'budget', 'form', 'field', 'detail', 'technology', 'platform', 'content', 'domain', 'hosting', 'language', 'feature', 'file'])
const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))

/** Keeps a title only when every word and number in it comes from the client's message. */
function groundedTitle(title: string, quote: string, message: string) {
  const said = new Set(wordsOf(message))
  return !title.includes('•') && wordsOf(title).every(w => SMALL.has(w) || said.has(w)) ? title : quote
}

export function locate(items: Stated['items'], message: string, prefix = 'stated'): Found[] {
  const seen: Span[] = []
  return items.flatMap((item, i) => {
    const at = locateQuote(message, item.quote)
    const span = at && trimEnd(message, at)
    if (!span || seen.some(s => same(s, span))) return []
    seen.push(span)
    const quote = message.slice(span.start, span.end)
    return [{ id: `${prefix}-${i}`, category: item.category, title: groundedTitle(item.text, quote, message), quote, span }]
  }).slice(0, 12)
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && a.end > b.start
/** Doubt in a detail. "About" counts only before a number, because it is also the name of a page. */
export const INEXACT = /\b(?:about|around)\s+(?:a |an )?(?:[₹$€£]|rs\b|inr\b|usd\b|\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|dozen\b|week\b|month\b)|\b(?:approx\w*|roughly|nearly|almost|maybe|perhaps|probably|possibly|ideally|hopefully|preferably|not sure|might|or so|some kind)\b/i

/** Two spans are the same point when they share most of the longer one. */
export function same(a: Span, b: Span) {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start)
  return shared >= 0.6 * Math.max(a.end - a.start, b.end - b.start)
}

/** "I want a new portfolio website" is the whole job, so asking about it helps nobody. */
export const wholeJob = (quote: string) => /\b(?:web\s?site|web\s?page|online (?:store|shop)|site)\b/i.test(quote) && !/\d/.test(quote) && quote.split(/\s+/).length <= 8

export function statedPoint(f: Found, verdict: Verdict, message: string, shaky: boolean): Point {
  const taken = undercut(message, f.span)
  const settled = verdict === 'settles' && !taken && !shaky
  return {
    id: f.id, kind: 'stated', title: f.title, label: settled ? 'confirmed' : 'unclear', category: f.category,
    quote: f.quote, span: f.span, answers: [], question: settled ? null : wrote(f.quote, 'Could you say more about this?'),
    trace: { quoted: 1, total: 1, verdict, rule: verdict === 'failed' ? 'The check failed, so we treat this as unclear'
      : taken ? 'The words around the quote take it back or soften it' : shaky ? 'The quote has words that can mean different things' : settled ? 'The client states this, and the check agreed' : 'The client’s words leave room for doubt' },
  }
}
