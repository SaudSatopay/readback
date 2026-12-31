/**
 * The brakes on a client's answer. The strong model says what a sentence does to a point.
 * These plain rules can hold that back, but never push it further.
 */

/** Words that always mean "not decided yet". Longer conditions are left to the model, which reads the whole reply. */
const UNSURE = /\b(?:maybe|might|perhaps|possibly|probably|not sure|unsure|undecided)\b/i
const ASKS = /^\W*(?:and |but |so |or |please )*(?:can|could|would|should|shall|will|is|are|do|does|what if|how about|what about)\b/i

/** The part of a sentence between commas that holds the quote. "We'll send photos, maybe a video too" is sure about the photos. */
function clause(sentence: string, quote: string): { words: string; last: boolean } {
  const from = Math.max(0, sentence.indexOf(quote)), to = from + quote.length
  const cuts = [...sentence.matchAll(/[,;](?=\s)|\s(?=(?:and|but|so)\s)/gi)].map(m => m.index)
  const start = cuts.filter(c => c <= from).at(-1) ?? 0, end = cuts.find(c => c >= to) ?? sentence.length
  return { words: sentence.slice(start, end).replace(/^[,;\s]+/, ''), last: !/[\p{L}\p{N}]/u.test(sentence.slice(end)) }
}

/** True when the words around a quote leave it undecided, or only ask. */
export function undecided(sentence: string, quote: string): boolean {
  const { words, last } = clause(sentence, quote)
  return UNSURE.test(words) || (/\?\s*$/.test(sentence) && (last || ASKS.test(words)))
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
/** Words that join other words and say nothing new. */
const JOINING = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'by', 'at', 'with', 'from', 'is', 'are', 'be', 'page', 'pages', 'round', 'rounds', 'also', 'only', 'plus', 'included', 'including'])
const tokens = (text: string) => (text.toLowerCase().match(/\d[\d,.]*\d|[\p{L}\p{N}]+/gu) ?? []).map(w => (NUMBERS.includes(w) ? String(NUMBERS.indexOf(w)) : /^\d/.test(w) ? w.replace(/,/g, '') : w.replace(/(?<=\p{L}{3})s$/u, '')))
/** True when every word of a sentence is already in the text. */
export const holds = (text: string, sentence: string) => { const known = new Set(tokens(text)); return tokens(sentence).every(t => known.has(t) || JOINING.has(t)) }
export const amounts = (text: string) => tokens(text).filter(t => /^\d/.test(t))

/**
 * How the brief may write a point after a change. The model proposes the words, and code accepts them only when the client wrote every one.
 * A number may be new only if `allowed` lists it. Null means: show the client's sentence instead.
 */
export function theirWords(proposal: string | null, sources: string[], allowed: string[] = []): string | null {
  const text = proposal?.trim().replace(/[\s.,;:]+$/, '')
  if (!text || text.includes('•')) return null
  const known = new Set([...sources.flatMap(tokens), ...allowed])
  return tokens(text).every(t => known.has(t) || JOINING.has(t)) ? text : null
}
