import { COUNT, toNumber } from './context'

const ITEM = /\s*(?:;|,|&|\band\b|\bplus\b)\s*/i
const clean = (s: string) => s.replace(/^(?:an?|the|one|with|our)\s+/i, '').replace(/[.!?]+$/, '').trim()

/** The names in a list of pages, such as "Home, Menu and Contact". Empty when the words are not a list. */
export function pageNames(text: string): string[] {
  // "Home (with the pictures), About" is two pages. A remark in brackets is no name.
  if (/pages?\b[^:(\n]{0,30}:/i.test(text)) text = text.replace(/\s*\([^)]*\)/g, '')
  const listed = (text.match(/pages?\b[^:(\n]{0,30}[:(–—]\s*([^)\n]+)/i) ?? text.match(/pages?\s+(?:are|will be|include)\s+([^\n]+)/i))?.[1], after = listed ?? text
  const list = after.split(/[.!?](?:\s|$)/)[0]
  // "Books (all 10 titles); Terms and conditions" is split only at its semicolons.
  const names = list.split(list.includes(';') ? ';' : ITEM).map(clean).filter(Boolean)
  return names.length > (listed ? 0 : 1) && names.every(n => n.split(/\s+/).length <= 4) ? names : []
}

export interface PageCount { count: number; words: string }

/** The number in front of "pages", with the words that carry it. "One more page" is not a total. */
export function pagesSaid(text: string): PageCount | null {
  const m = text.match(new RegExp(`(?<![\\w-])(${COUNT})[\\s-]+(?!(?:more|extra|additional|other)\\b)(?:[a-z]+[\\s-]+){0,2}pages?\\b(?:\\s*[:(–—]\\s*[^.;!?\\n]+)?`, 'i'))
  return m && { count: toNumber(m[1]), words: m[0].trim() }
}

/** Names that pages usually have. After a colon, one of them shows that a list names pages. In brackets, half of the list must look like this. */
const USUAL = /^(?:home|homepage|landing|about|contact|services?|products?|menu|gallery|shop|store|blog|news|faqs?|team|pric(?:es?|ing)|portfolio|projects?|our work|testimonials?|reviews?|events?|careers?|jobs|bookings?|classes|courses|rooms|terms|privacy|policies|login|cart|checkout|account)\b/i

/**
 * True when a page count can't fit the list beside it, as in "four pages: Home, Services, About".
 * "Terms and conditions" may be one page or two, so both counts are accepted. A list that can't be counted for sure never counts as wrong.
 */
export function listMisfit(text: string): { said: PageCount; names: string[] } | null {
  const said = pagesSaid(text)
  if (!said || !/pages?\b[^:(\n]{0,30}[:(–—]/i.test(said.words)) return null
  // "Products (with 3 categories)" is one page.
  const colon = /pages?\b[^:(\n]{0,30}:/i.test(said.words), words = colon ? said.words.replace(/\([^)]*\)/g, '') : said.words
  const names = pageNames(words)
  // "6 service pages" is more than one page.
  const usual = names.filter(n => USUAL.test(n)).length
  if (!names.length || names.some(n => new RegExp(`(?<![\\w-])${COUNT}\\b`, 'i').test(n)) || (colon ? usual < 1 : usual * 2 < names.length)) return null
  // "Contact, nothing fancy": the last piece may be a remark, so too many names count only when they are all usual ones.
  return said.count > names.length || (said.count < words.split(/[,;]/).length && said.count < usual) ? { said, names } : null
}

/** The pages to build, one name each. Empty when the words name no pages, as in "a simple, clean landing page". */
export function pagesToBuild(text: string): string[] {
  const names = pageNames(text)
  if (!/pages?\b[^:(\n]{0,30}[:–—]/i.test(text) && names.filter(n => USUAL.test(n)).length * 2 < names.length) return []
  // "…, all in Hindi" is a remark, not a page.
  return names.filter(n => !/^(?:all|in|with|nothing|only|plus|every|each|no|both|etc)\b/i.test(n)).map(n => n.replace(/\s+pages?$/i, '')).map(n => n[0].toUpperCase() + n.slice(1))
}
