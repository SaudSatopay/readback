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

const plain = (name: string) => name.toLowerCase().replace(/\s+(?:page|us)$/, '').replace(/^homepage$/, 'home')
const has = (names: string[], name: string) => names.some(n => plain(n) === plain(name))
export const samePages = (a: string[], b: string[]) => a.length === b.length && a.every(n => has(b, n))

const NAME = '((?:[\\p{L}\\p{N}\'’-]+\\s?){1,3}?)'
const END = '(?:\\s+pages?)?\\s*(?=[.,;!)]|$|\\s(?:but|so|still|and (?:keep|remove|drop|still)))'
const SWAP = new RegExp(`\\b(?:replac\\w*|swap)\\s+(?:the\\s+)?${NAME}\\s*(?:page\\s+)?(?:with|by|for)\\s+(?:an?\\s+|the\\s+)?${NAME}${END}`, 'giu')
const ADD = /\b(?:add(?:ing)?|plus)\s+(?:an?\s+|the\s+)?([^.;!?\n]+)/giu
const REMOVE = /\b(?:remov\w*|drop\w*|delet\w*|without)\s+(?:the\s+)?([^.;!?\n]+)/giu
const names = (text: string) => text.split(ITEM).map(s => clean(s).replace(/\s+pages?$/i, '')).filter(s => s && s.split(/\s+/).length <= 3)

/**
 * The page list after a change such as "adding About" or "replace Menu with About". Null when the words don't touch the list.
 * `near` holds the sentences around it. A swap or a removal may stand there, because it must name a page we already know.
 */
export function nextPages(before: string[], own: string, near = own): string[] | null {
  const whole = /pages?\b[^:(\n]{0,30}[:(]/i.test(own) ? pageNames(own) : []
  if (whole.length) return whole
  if (!before.length) return null
  let list = [...before], touched = false
  for (const [, from, to] of near.matchAll(SWAP)) {
    if (!has(list, from.trim())) continue
    list = list.map(n => (plain(n) === plain(from.trim()) ? clean(to.trim()) : n)); touched = true
  }
  for (const [, gone] of near.matchAll(REMOVE)) for (const name of names(gone)) if (has(list, name)) { list = list.filter(n => plain(n) !== plain(name)); touched = true }
  for (const [, more] of own.matchAll(ADD)) for (const name of names(more)) if (!has(list, name)) { list.push(name); touched = true }
  return touched ? list : null
}
