import type { DecisionId, Span } from './types'

export const COUNT = '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)'
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
/** "four" or "4" as a number. */
export const toNumber = (word: string) => { const w = word.toLowerCase(); return WORDS.includes(w) ? WORDS.indexOf(w) : { fifteen: 15, twenty: 20 }[w] ?? Number(w) }

const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const NTH = '\\d{1,2}(?:st|nd|rd|th)?'
const YEAR = '(?:,?\\s+\\d{4})?'

const PAGES = new RegExp(`(?<!\\w)(?:(?:about|around|up to|at least|under|over|max|min|between)\\s+)?(?:${COUNT}\\s*(?:-|–|—|/|to|or|and)\\s*)?${COUNT}[\\s-]*pages?\\b`, 'gi')
const DATES = new RegExp([
  `\\bby\\s+(?:(?:next|this)\\s+)?(?:${DAY}|tomorrow)\\b`, `\\bby\\s+(?:the\\s+)?${NTH}\\s+(?:of\\s+)?${MONTH}\\b${YEAR}`,
  `\\bby\\s+${MONTH}\\s+${NTH}\\b${YEAR}`, `\\bby\\s+\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}\\b`,
  `\\bwithin\\s+${COUNT}\\s+(?:working\\s+|business\\s+)?(?:day|week|month)s?\\b`,
].join('|'), 'gi')

/** The date or period inside a longer sentence, as in "replace the old deadline with 30 April 2027". */
const WHEN = new RegExp(`\\b(?:${NTH}\\s+(?:of\\s+)?${MONTH}\\b${YEAR}|${MONTH}\\s+${NTH}\\b${YEAR}|(?:next\\s+)?${DAY}|${COUNT}\\s+(?:working\\s+|business\\s+)?(?:day|week|month)s?)\\b`, 'i')
export const dateIn = (text: string) => text.match(WHEN)?.[0] ?? null

/** Words that soften a statement. */
const HEDGE = /\b(?:about|around|approx\w*|roughly|nearly|almost|maybe|perhaps|probably|possibly|ideally|hopefully|preferably|if possible|or so|up to|at least|at most|minimum|maximum|max|min|under|over|more than|less than|fewer than|between|tentative\w*|not sure|unsure|could|might|or)\b/i
const NEGATION = /\b(?:no|not|never|without|cannot|don['’]?t|doesn['’]?t|isn['’]?t|won['’]?t|can['’]?t|needn['’]?t)\b/i
/** The client gives a date, then takes the pressure off. */
export const RELAXED = /\bno (?:rush|hurry)\b|\bflexible\b|\blater is (?:ok|okay|fine)\b|\bnext (?:week|month) is (?:ok|okay|fine)\b/i
/** A date for something other than the finished site. */
const OTHER_DATE = /\b(?:quotes?|quotation|proposal|estimate|call|meet(?:ing)?|reply|respond|send|sending|share|photos?|invoice|payment|interview)\b/i
/** A page count for some other site. */
const OTHER_PAGES = /\b(?:current|existing|old|previous|competitors?|their|other)\b|\b(?:site|website|it|they)\s+(?:already\s+)?ha(?:s|ve|d)\b/i
const ABOUT_JOB = /\b(?:site|website|web|pages?|shop|store|project|job|work|it|this|everything|done|ready|live|launch\w*|finish\w*|complet\w*|deliver\w*|need\w*|want\w*|deadline|required)\b/i

/** Where the sentence around a place starts and ends. A line break ends a sentence too. */
export function sentenceSpan(message: string, span: Span): Span {
  const before = message.slice(0, span.start), after = message.slice(span.end)
  const from = Math.max(...[...before.matchAll(/[.!?](?=\s)|\n/g)].map(m => m.index + 1), 0)
  const ended = /[.!?]\s*$/.test(message.slice(span.start, span.end))
  const to = ended ? -1 : after.search(/[.!?](?=\s|$)|\n/)
  const end = ended ? span.end : to < 0 ? message.length : span.end + to + 1
  const lead = message.slice(from).match(/^[\s\-*•]*/)![0].length
  return { start: Math.min(from + lead, span.start), end }
}

/** The sentence around a place in the message. */
export function sentenceAt(message: string, span: Span): string {
  const s = sentenceSpan(message, span)
  return message.slice(s.start, s.end).trim()
}

export interface Mention { quote: string; span: Span; value: string; doubt: boolean; other: boolean }

const pageCount = (quote: string) => {
  const word = quote.toLowerCase().match(new RegExp(`(${COUNT})[\\s-]*pages?$`, 'i'))?.[1] ?? ''
  return String(WORDS.includes(word) ? WORDS.indexOf(word) : Number(word) || word)
}

/** Every exact page count or named date in the message, with a note on how far the sentence can be trusted. */
export function mentions(id: DecisionId, message: string): Mention[] {
  if (id !== 'pages' && id !== 'deadline') return []
  return [...message.matchAll(id === 'pages' ? PAGES : DATES)].map(m => {
    const span = { start: m.index, end: m.index + m[0].length }
    const sentence = sentenceAt(message, span)
    const other = id === 'pages' ? OTHER_PAGES.test(sentence) : OTHER_DATE.test(sentence) || !ABOUT_JOB.test(sentence)
    return {
      quote: m[0], span, other, value: id === 'pages' ? pageCount(m[0]) : m[0].toLowerCase().replace(/\s+/g, ' '),
      doubt: HEDGE.test(sentence) || NEGATION.test(sentence) || /\?$/.test(sentence) || (id === 'deadline' && RELAXED.test(message)),
    }
  })
}

/** True when the message says something else about the same point, away from this quote. */
export function contradicted(id: DecisionId, message: string, span: Span): boolean {
  if (id === 'deadline' && RELAXED.test(message)) return true
  const all = mentions(id, message).filter(m => !m.other)
  const mine = all.filter(m => m.span.start < span.end && m.span.end > span.start)
  return all.some(m => !mine.includes(m) && (mine.length ? mine.every(x => x.value !== m.value) : id === 'pages'))
}

/** True when the words just before a quote take it back or soften it, as in "we don't want | a blog". */
export function undercut(message: string, span: Span): boolean {
  const clause = message.slice(0, span.start).split(/[.!?;,:\n]|\b(?:and|but)\b/i).at(-1)!.trim().split(/\s+/).slice(-6).join(' ')
  return NEGATION.test(clause) || /\b(?:maybe|perhaps|possibly|probably|might|could|ideally|hopefully|if possible|not sure|unsure)\b/i.test(clause)
}
