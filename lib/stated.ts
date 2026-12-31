/** Details the client stated that are not one of our decisions, such as a budget. Used for the first message and for later answers. */
import { undercut } from './context'
import { locateQuote, trimEnd } from './match'
import { wrote } from './say'
import type { Stated } from './ai/extract'
import type { Point, Span, Verdict } from './types'
import { findVague } from './vague'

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

/** Words in a name that tell nothing by themselves. */
const PLAIN = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'on', 'in', 'by', 'no', 'not', 'page', 'list', 'count', 'number', 'form', 'field', 'detail', 'feature', 'file', 'web', 'website', 'site', 'new',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twelve'])
const nameWords = (name: string) => wordsOf(name).filter(w => !PLAIN.has(w) && !/^\d+$/.test(w))
/** True when one name says nothing that the other doesn't: "Budget" and "Budget limit". */
const sameName = (a: Found, b: Found) => { const x = nameWords(a.name), y = nameWords(b.name); return x.every(w => y.includes(w)) || y.every(w => x.includes(w)) }

/** What each decision already covers. A detail that shares its words with a decision is news only when its name says something else. */
const SUBJECT: Record<string, RegExp> = {
  deadline: /^(?:deadline|launch\w*|live|go|date|day|timeline|delivery|due|before|by)$/, pages: /^(?:landing|section|home|about|contact|menu|service|gallery)$/, payments: /^(?:pay\w*|online|upi|card|razorpay|stripe|paypal|cod|cash|checkout)$/,
  text_by: /^(?:text|content|copy|writing|written|copywriting)$/, photos_by: /^(?:photo\w*|image|picture|visual|media|content)$/, logo: /^(?:logo|brand\w*)$/, revisions: /^(?:revision|change|round)$/,
  finished_when: /^(?:finish\w*|done|complet\w*|approv\w*|accept\w*|live|launch|handover|final|sign|off)$/, enquiry_form: /^(?:contact|enquiry|inquiry|quote|name|phone|email|date|time|preferred|message|asks?)$/, self_edit: /^(?:self|edit\w*|update\w*|admin|panel|dashboard|cms|easy|manage\w*|change|date|content|text)$/,
}
/** True when the decisions that quote the same words cover everything the name says. */
export function covered(f: Found, decisions: Point[]): boolean {
  const near = decisions.filter(p => p.span && overlaps(p.span, f.span))
  if (!near.length) return false
  return (f.category === 'date' && near.some(p => p.id === 'deadline')) || nameWords(f.name).every(w => near.some(p => SUBJECT[p.id]?.test(w)))
}
/**
 * True when a detail is a feature of its own that only shares its words with a decision: "Class booking" beside the contact form.
 * Doubt about the one says nothing against the other. The job itself, a matter of taste and what "finished" means are never of their own.
 */
export function elsewhere(f: Pick<Found, 'name' | 'category'>, decision: string): boolean {
  const words = nameWords(f.name), subject = SUBJECT[decision]
  return (f.category === 'feature' || f.category === 'deliverable') && decision !== 'finished_when' && !!subject && words.length > 0
    && !/\b(?:web\s?)?(?:site|page|shop|store)s?\b/i.test(f.name) && !findVague(f.name).length && !words.some(w => subject.test(w))
}
/** A question about money or time. The line for the client's question covers a budget found in the same words. */
export const aboutPrice = (f: Found) => nameWords(f.name).every(w => /^(?:budget|price|cost|quote|rate|under|limit|max\w*|tight|deadline|start|time|timeline|\d*k)$/.test(w))

/** "and stock availability", "- Selling guide" */
const LEAD = /^(?:[-•*]\s+|(?:and|also|plus|aur)\s+)+(?=\S)/i

export function locate(items: Stated['items'], message: string, prefix = 'stated'): Found[] {
  const all = items.flatMap((item, i): Found[] => {
    const at = locateQuote(message, item.quote)
    const end = at && trimEnd(message, at)
    if (!end) return []
    const lead = message.slice(end.start, end.end).match(LEAD)?.[0].length ?? 0, span = { start: end.start + lead, end: end.end }
    const quote = message.slice(span.start, span.end)
    return [{ id: `${prefix}-${i}`, category: item.category, title: groundedTitle(item.text, quote, message), name: item.text, quote, span }]
  })
  const out: Found[] = []
  for (const f of all) {
    const twin = out.findIndex(o => overlaps(o.span, f.span) && sameName(o, f))
    // The same thing found twice. The longer quote says more.
    if (twin >= 0) { if (f.quote.length > out[twin].quote.length) out[twin] = { ...f, id: out[twin].id, name: out[twin].name, title: out[twin].title }; continue }
    out.push(f)
  }
  // The AI may give the whole sentence for each of two requests. Each keeps its own piece, if that is safe to cut.
  const cut = out.map(f => (out.some(o => o !== f && same(o.span, f.span)) ? narrow(f, message) ?? f : f))
  return cut.filter((f, i) => !cut.slice(0, i).some(o => o.title === f.title && o.quote === f.quote)).slice(0, 12)
}

/** "booking" and "book" are the same word here. */
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && a.slice(0, 4) === b.slice(0, 4))
const DENIES = /\b(?:no|not|never|without|nothing|except|cannot|nahi|(?:do|does|did|is|are|was|were|wo|ca|could|should|would|must|need|has|have)n['’]?t)\b/i

/**
 * The part of a longer quote that names this detail, such as "a WhatsApp button" in "online booking and a WhatsApp button".
 * Null when cutting could change the meaning, so the whole quote stays: a repeated line is a smaller mistake than a lost request.
 */
export function narrow(f: Found, message: string, byName = true): Found | null {
  const own = nameWords(f.name)
  // "We don't want popups, ads and videos": without the "don't", each piece would say the opposite.
  if (!own.length || DENIES.test(f.quote)) return null
  const cuts = [...f.quote.matchAll(/[,;]\s+|\s+(?:and|with|plus|also|aur|&)\s+/gi)], from = [0, ...cuts.map(c => c.index + c[0].length)], to = [...cuts.map(c => c.index), f.quote.length]
  const hits = (text: string) => { const words = wordsOf(text); return own.filter(o => words.some(w => alike(o, w))).length }
  const parts = from.map((start, i) => ({ start, end: to[i], hits: hits(f.quote.slice(start, to[i])) })).sort((a, b) => b.hits - a.hits)
  let part = parts.length > 1 && parts[0].hits > parts[1].hits ? parts[0] : null
  // Nothing divides the sentence, as in "a WordPress website live by 15 March". Then the name itself is the piece.
  const named = f.quote.toLowerCase().indexOf(f.name.toLowerCase())
  if (!part && byName && named >= 0) part = { start: named, end: named + f.name.length, hits: 1 }
  if (!part) return null
  const lead = f.quote.slice(part.start, part.end).match(LEAD)?.[0].length ?? 0
  const span = trimEnd(message, { start: f.span.start + part.start + lead, end: f.span.start + part.end }), quote = message.slice(span.start, span.end)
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

/** "We need a website for our gym" is the job itself, not a detail of it. "A WordPress website" and "a website for ₹40,000" do say something. */
export function onlyTheJob(quote: string): boolean {
  const words = quote.replace(/\bfor (?:my|our|a|an|the) [\p{L}'’-]+(?: [\p{L}'’-]+)?\W*$/iu, '').replace(/\b\d+[\s-]*pages?\b/gi, 'page').toLowerCase().match(/[\p{L}\p{N}₹$€£]+/gu) ?? []
  return words.some(w => /^(?:web|website|site|webpage|page)s?$/.test(w)) && words.every(w => JOB.has(w))
}
const JOB = new Set(['i', 'we', 'my', 'our', 'us', 'me', 'a', 'an', 'the', 'need', 'want', 'would', 'like', 'looking', 'for', 'to', 'get', 'have', 'with', 'of', 'build', 'make', 'create', 'design', 'new', 'is', 'are', 'please', 'web', 'website', 'site', 'webpage', 'page', 'pages', 'landing', 'online',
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
