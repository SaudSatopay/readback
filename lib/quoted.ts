const blank = (s: string) => s.replace(/[^\n]/g, ' ')
const WROTE = /^[ \t]*On\b[^\n]{5,200}(?:\n[^\n]{0,120})?\bwrote:[ \t]*$/m
const ORIGINAL = /^[ \t]*-{2,}[ \t]*Original Message[ \t]*-{2,}/im
const HEADERS = /^[ \t]*From:[^\n]*\n(?:[ \t]*(?:Sent|Date|To|Cc|Subject):[^\n]*\n?){1,5}/im

/**
 * Blanks older messages quoted inside an email, so only the sender's own words are read.
 * The result has the same length, so every offset still fits. If nothing else is left, the text is kept whole.
 */
export function ownWords(text: string): string {
  let own = text
  for (const mark of [ORIGINAL, HEADERS]) {
    const at = own.match(mark)
    if (at?.index && own.slice(0, at.index).trim()) own = own.slice(0, at.index) + blank(own.slice(at.index))
  }
  const wrote = own.match(WROTE)
  if (wrote?.index !== undefined) {
    const after = wrote.index + wrote[0].length
    // Replies can sit below the quote, so keep unquoted lines when the quote is marked with ">".
    const rest = /^[ \t]*>/m.test(own.slice(after)) ? own.slice(after) : blank(own.slice(after))
    own = own.slice(0, wrote.index) + blank(wrote[0]) + rest
  }
  own = own.replace(/^[ \t]*>[^\n]*/gm, blank)
  return own.trim() ? own : text
}
