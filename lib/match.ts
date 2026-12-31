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
