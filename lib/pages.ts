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

/**
 * True when a page count can't fit the list beside it, as in "four pages: Home, Services, About".
 * "Terms and conditions" may be one page or two, so both counts are accepted.
 */
export function listMisfit(text: string): { said: PageCount; named: number } | null {
  const said = pagesSaid(text)
  const names = said ? pageNames(said.words) : []
  if (!said || !names.length || !/pages?\b[^:(\n]{0,30}[:(–—]/i.test(said.words)) return null
  const fewest = said.words.split(/[,;]/).length
  return said.count > names.length || said.count < fewest ? { said, named: names.length } : null
}
