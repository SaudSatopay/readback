import { COUNT, toNumber } from './context'

const ITEM = /\s*(?:;|,|&|\band\b|\bplus\b)\s*/i
const clean = (s: string) => s.replace(/^(?:an?|the|one|with|our)\s+/i, '').replace(/[.!?]+$/, '').trim()

/** The names in a list of pages, such as "Home, Menu and Contact". Empty when the words are not a list. */
export function pageNames(text: string): string[] {
  const after = text.match(/pages?\b[^:(\n]{0,30}[:(–—]\s*([^)\n]+)/i)?.[1] ?? text
  const list = after.split(/[.!?](?:\s|$)/)[0]
  // "Books (all 10 titles); Terms and conditions" is split only at its semicolons.
  const names = list.split(list.includes(';') ? ';' : ITEM).map(clean).filter(Boolean)
  return names.length > 1 && names.every(n => n.split(/\s+/).length <= 4) ? names : []
}

export interface PageCount { count: number; words: string }

/** The number in front of "pages", with the words that carry it. */
export function pagesSaid(text: string): PageCount | null {
  const m = text.match(new RegExp(`(?<![\\w-])(${COUNT})[\\s-]+(?:[a-z]+[\\s-]+){0,2}pages?\\b(?:\\s*[:(–—]\\s*[^.;!?\\n]+)?`, 'i'))
  return m && { count: toNumber(m[1]), words: m[0].trim() }
}

/** Names that pages usually have. A list counts as a page list only when at least half of it looks like this. */
const USUAL = /^(?:home|homepage|landing|about|contact|services?|products?|menu|gallery|shop|store|blog|news|faqs?|team|pric(?:es?|ing)|portfolio|projects?|our work|testimonials?|reviews?|events?|careers?|jobs|bookings?|classes|courses|rooms|terms|privacy|policies|login|cart|checkout|account)\b/i

/**
 * True when a page count can't fit the list beside it, as in "four pages: Home, Services, About".
 * "Terms and conditions" may be one page or two, so both counts are accepted. A list that can't be counted for sure never counts as wrong.
 */
export function listMisfit(text: string): { said: PageCount; names: string[] } | null {
  const said = pagesSaid(text)
  if (!said || !/pages?\b[^:(\n]{0,30}[:(–—]/i.test(said.words)) return null
  // "Products (with 3 categories)" is one page.
  const words = /pages?\b[^:(\n]{0,30}:/i.test(said.words) ? said.words.replace(/\([^)]*\)/g, '') : said.words
  const names = pageNames(words)
  // "6 service pages" is more than one page.
  if (!names.length || names.some(n => new RegExp(`(?<![\\w-])${COUNT}\\b`, 'i').test(n)) || names.filter(n => USUAL.test(n)).length * 2 < names.length) return null
  return said.count > names.length || said.count < words.split(/[,;]/).length ? { said, names } : null
}
