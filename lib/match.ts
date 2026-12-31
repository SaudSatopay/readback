import type { Span } from './types'

const INVISIBLE = /[\u200b-\u200d\u2060\ufe0f\ufeff]/
const WORD = /[\p{L}\p{N}]/u

/** Folds case, spacing, curly quotes and dashes. `at[i]` is where folded character i came from. */
function fold(text: string) {
  let out = ''
  const at: number[] = []
  for (let i = 0; i < text.length; i++) {
    let c = text[i]
    if (INVISIBLE.test(c)) continue
    if (/\s/.test(c)) {
      if (!out || out.endsWith(' ')) continue
      c = ' '
    } else if (/[“”„«»]/.test(c)) c = '"'
    else if (/[‘’‚′]/.test(c)) c = "'"
    else if (/[‐‑‒–—−]/.test(c)) c = '-'
    else c = c.toLowerCase()
    for (const unit of c) { out += unit; at.push(i) }
  }
  return { out, at }
}

function find(message: string, wanted: string): Span | null {
  const { out, at } = fold(message)
  for (let from = out.indexOf(wanted); from >= 0; from = out.indexOf(wanted, from + 1)) {
    const to = from + wanted.length
    const cutsWord = (i: number) => i > 0 && i < out.length && WORD.test(out[i - 1]) && WORD.test(out[i])
    if (!cutsWord(from) && !cutsWord(to)) return { start: at[from], end: at[to - 1] + 1 }
  }
  return null
}

/** Drops a full stop or comma from the end of a span. */
export function trimEnd(message: string, span: Span): Span {
  const extra = message.slice(span.start, span.end).match(/[\s.,;:!]+$/)?.[0].length ?? 0
  return { start: span.start, end: span.end - extra }
}

/** Finds a quote word for word. Returns where it sits in the original message, or null. */
export function findQuote(message: string, quote: string): Span | null {
  const wanted = fold(quote).out.trim()
  if (!WORD.test(wanted)) return null
  return find(message, wanted)
    // Readers sometimes wrap a quote in marks or add a full stop.
    ?? find(message, wanted.replace(/^[\s"'.,;:!…-]+|[\s"'.,;:!…-]+$/g, ''))
}

/** Words that change what a sentence means. A quote that added one of these is not the client's. */
const MATTERS = /^(?:no|not|never|without|cannot|\w+n['’]?t|maybe|perhaps|possibly|probably|about|around|only|\d+)$/i

/**
 * Finds a quote, forgiving a reader who tidied its ends, as in "I need a site" for "we run a shop and need a site".
 * It may drop up to two words, never one that changes the meaning, and returns only words the client wrote.
 */
export function locateQuote(message: string, quote: string): Span | null {
  const exact = findQuote(message, quote)
  if (exact) return exact
  const words = quote.trim().split(/\s+/)
  const tidy = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  for (const [from, to] of [[1, 0], [0, 1], [2, 0], [1, 1], [0, 2]]) {
    const dropped = [...words.slice(0, from), ...words.slice(words.length - to)]
    const kept = words.slice(from, words.length - to)
    if (kept.length < 3 || dropped.some(w => MATTERS.test(tidy(w)))) continue
    const span = findQuote(message, kept.join(' '))
    const before = span ? message.slice(0, span.start).trim().split(/\s+/).slice(-2) : []
    if (span && !before.some(w => MATTERS.test(tidy(w)))) return span
  }
  return null
}
