/** Small helpers that keep sentences correct whatever goes into them. */

const inner = (quote: string) => quote.trim().replace(/[\s.,;:]+$/, '')

/** The client's words in quote marks, without a stray full stop inside. */
export const quoted = (quote: string) => `“${inner(quote)}”`

/** The same at the end of a sentence. A question mark inside already ends it. */
export const quotedEnd = (quote: string) => `${quoted(quote)}${/[?!]$/.test(inner(quote)) ? '' : '.'}`

export const wrote = (quote: string, then: string) => `You wrote ${quotedEnd(quote)} ${then}`

/** "1 point is", "3 points are". */
export const count = (n: number, one: string, verb: [one: string, many: string]) => `${n} ${one}${n === 1 ? '' : 's'} ${verb[n === 1 ? 0 : 1]}`

/** "pages, deadline and budget" */
export const listed = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0] ?? '')
