/** Details the client stated that are not one of our decisions, such as a budget. Used for the first message and for later answers. */
import { undercut } from './context'
import { locateQuote, trimEnd } from './match'
import { wrote } from './say'
import type { Stated } from './ai/extract'
import type { Point, Span, Verdict } from './types'

export interface Found { id: string; category: Point['category']; title: string; /** The short name the AI gave it, also when the client never used those words. */ name: string; quote: string; span: Span }

/** Small words and plain headings, which add nothing the client didn't say. */
const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'on', 'in', 'by',
  'page', 'pages', 'list', 'budget', 'form', 'field', 'detail', 'technology', 'platform', 'content', 'domain', 'hosting', 'language', 'feature', 'file'])
const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))

/** "Booking" is fine when the client wrote "book". */
const stem = (w: string) => (w.length > 6 ? w.replace(/ing$/, '') : w)

/** Keeps a title only when every word and number in it comes from the client's message. */
function groundedTitle(title: string, quote: string, message: string) {
  const said = new Set(wordsOf(message))
  return !title.includes('•') && wordsOf(title).every(w => SMALL.has(w) || said.has(w) || said.has(stem(w))) ? title : quote
}

export function locate(items: Stated['items'], message: string, prefix = 'stated'): Found[] {
  const all = items.flatMap((item, i): Found[] => {
    const at = locateQuote(message, item.quote)
    const end = at && trimEnd(message, at)
    if (!end) return []
    // "and stock availability", "- Selling guide"
    const lead = message.slice(end.start, end.end).match(/^(?:[-•*]\s+|(?:and|also|plus)\s+)+(?=\S)/i)?.[0].length ?? 0, span = { start: end.start + lead, end: end.end }
    const quote = message.slice(span.start, span.end)
    return [{ id: `${prefix}-${i}`, category: item.category, title: groundedTitle(item.text, quote, message), name: item.text, quote, span }]
  })
  const out: Found[] = []
  for (const f of all) {
    // One lies inside the other. Either the longer one is really two requests, or the shorter one says nothing new.
    const inside = out.findIndex(o => !same(o.span, f.span) && ((o.span.start <= f.span.start && o.span.end >= f.span.end) || (f.span.start <= o.span.start && f.span.end >= o.span.end)))
    if (inside >= 0) {
      const o = out[inside], [long, short] = o.quote.length > f.quote.length ? [o, f] : [f, o], part = piece(long, message, false)
      if (part && !overlaps(part.span, short.span)) { out[inside] = o === long ? part : o; out.push(f === long ? part : f) } else out[inside] = long
      continue
    }
    const twin = out.findIndex(o => same(o.span, f.span) || (overlaps(o.span, f.span) && ownTitleWords(f.name).length > 0 && ownTitleWords(f.name).join() === ownTitleWords(o.name).join()))
    if (twin < 0) { out.push(f); continue }
    // The AI may give the whole sentence for each of two requests. Each one keeps only its own piece.
    const mine = piece(f, message), theirs = piece(out[twin], message)
    if (!mine || (theirs && same(theirs.span, mine.span)) || out.some((o, i) => i !== twin && same(o.span, mine.span))) continue
    if (theirs) out[twin] = theirs
    if (!same(out[twin].span, mine.span)) out.push(mine)
  }
  return out.slice(0, 12)
}

/** Words that name a point the ten decisions already cover. A detail made only of these is not news. */
const COVERED = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|deadline|launch\w*|live|date|dates|timeline|pay\w*|upi|text|content|copy|photo\w*|image\w*|picture\w*|logo\w*|brand\w*|revision\w*|change\w*|round\w*|finish\w*|done|complet\w*|approv\w*|contact|enquiry|edit\w*|update\w*|admin|panel|self|easy|landing|no|not|web|website\w*|site\w*|client|visitor)$/
/** The words that make a detail different from everything else in the brief. */
export const ownTitleWords = (title: string) => wordsOf(title).filter(w => !SMALL.has(w) && !COVERED.test(w) && !/^\d+$/.test(w))

/** "booking" and "book" are the same word here. */
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && a.slice(0, 4) === b.slice(0, 4))

/** The part of a longer quote that names this detail, such as "a WhatsApp button" in "online booking and a WhatsApp button". Null when no part does. */
export function piece(f: Found, message: string, byName = true): Found | null {
  const own = ownTitleWords(f.name), cut = /\s*[,;]\s*|\s+(?:and|with|plus|also|aur|&)\s+/gi
  if (!own.length) return null
  const cuts = [...f.quote.matchAll(cut)], from = [0, ...cuts.map(c => c.index + c[0].length)], to = [...cuts.map(c => c.index), f.quote.length]
  const hits = (text: string) => { const words = wordsOf(text); return own.filter(o => words.some(w => alike(o, w))).length }
  const parts = from.map((start, i) => ({ start, end: to[i], hits: hits(f.quote.slice(start, to[i])) })).filter(p => p.hits).sort((a, b) => b.hits - a.hits)
  let part = parts.length && parts[0].hits > (parts[1]?.hits ?? 0) ? parts[0] : null
  // Nothing divides the sentence, as in "a WordPress website live by 15 March". Then the name itself is the piece.
  if (!part || (part.start === 0 && part.end === f.quote.length)) {
    const at = f.quote.toLowerCase().indexOf(f.name.toLowerCase())
    if (at < 0 || !byName) return null
    part = { start: at, end: at + f.name.length, hits: 1 }
  }
  const span = trimEnd(message, { start: f.span.start + part.start, end: f.span.start + part.end })
  const quote = message.slice(span.start, span.end)
  return { ...f, title: groundedTitle(f.name, quote, message), quote, span }
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && a.end > b.start
/** Doubt in a detail. "About" counts only before a number, because it is also the name of a page. */
export const INEXACT = /\b(?:about|around)\s+(?:a |an )?(?:[₹$€£]|rs\b|inr\b|usd\b|\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|dozen\b|week\b|month\b)|\b(?:approx\w*|roughly|nearly|almost|maybe|perhaps|probably|possibly|ideally|hopefully|preferably|not sure|might|or so|some kind)\b/i

/** Two spans are the same point when they share most of the longer one. */
export function same(a: Span, b: Span) {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start)
  return shared >= 0.6 * Math.max(a.end - a.start, b.end - b.start)
}

/** "We need a website for our gym" is the job itself, not a detail of it. "A WordPress website" does say something. */
export function onlyTheJob(quote: string): boolean {
  const words = wordsOf(quote.replace(/\bfor (?:my|our|a|an|the)\b.*$/i, ''))
  return words.some(w => /^(?:web|website|site|webpage|page)$/.test(w)) && words.every(w => JOB.has(w) || /^\d+$/.test(w))
}
const JOB = new Set(['i', 'we', 'my', 'our', 'us', 'me', 'a', 'an', 'the', 'need', 'want', 'would', 'like', 'looking', 'for', 'to', 'get', 'have', 'with', 'of', 'build', 'make', 'create', 'design', 'new', 'is', 'are', 'please', 'web', 'website', 'site', 'webpage', 'page', 'landing', 'online',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'])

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

const unsettled = (f: Found, title: string, question: string | null, rule: string): Point => ({
  id: f.id, kind: 'stated', title, label: 'unclear', category: f.category, quote: f.quote, span: f.span, answers: [], question, trace: { quoted: 1, total: 1, verdict: 'partly', rule },
})
/** "Could you maybe also do Instagram posts?" It is on the list, but nobody has agreed to it. */
export const wishPoint = (f: Found): Point => unsettled(f, f.title, wrote(f.quote, 'Should this be included?'), 'The client only wishes for this, or asks if it’s possible')
/** "Can you do it under 15k?" Only the user can answer that. */
export const theirQuestion = (f: Found): Point => ({ ...unsettled({ ...f, category: null }, f.quote.length <= 60 ? f.quote : f.title, null, 'The client asks you this, so only you can settle it'), asks: true })

/** "Earthy, premium look". The question about the look covers it, so it needs no line of its own. */
export const aboutLook = (f: Found) => /\b(?:look|feel|style|design|vibe|theme|aesthetic)s?\b/i.test(`${f.name} ${f.quote}`)
