import { DECISIONS } from './decisions'
import { isRange, type Labelled } from './label'
import { decisionPoint, withVagueWords } from './points'
import type { DecisionId, Review } from './types'

const COUNT = '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)'
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const NTH = '\\d{1,2}(?:st|nd|rd|th)?'
const YEAR = '(?:,?\\s+\\d{4})?'

const PAGES = new RegExp(`(?:(?:about|around|up to|at least|under|over|max|min)\\s+)?(?:${COUNT}\\s*(?:-|–|—|to|or)\\s*)?${COUNT}[\\s-]*pages?\\b`, 'gi')
const DATES = new RegExp([
  `\\bby\\s+(?:(?:next|this)\\s+)?(?:${DAY}|tomorrow)\\b`,
  `\\bby\\s+(?:the\\s+)?${NTH}\\s+(?:of\\s+)?${MONTH}\\b${YEAR}`,
  `\\bby\\s+${MONTH}\\s+${NTH}\\b${YEAR}`,
  `\\bby\\s+\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}\\b`,
  `\\bwithin\\s+${COUNT}\\s+(?:working\\s+|business\\s+)?(?:day|week|month)s?\\b`,
].join('|'), 'gi')
const RELAXED = /\bno (?:rush|hurry)\b|\bflexible\b/i

function look(id: DecisionId, message: string, pattern: RegExp, doubt = false): Labelled {
  const found = [...message.matchAll(pattern)].filter(m => !/\w/.test(message[m.index - 1] ?? ''))
  if (!found.length) return { label: 'open', quote: null, span: null, rule: 'Simple rules found nothing about this' }
  const [first] = found
  const at = { quote: first[0], span: { start: first.index, end: first.index + first[0].length } }
  if (found.some(m => isRange(id, m[0]))) return { label: 'unclear', ...at, rule: 'The client gave a range, not one answer' }
  if (doubt || new Set(found.map(m => m[0].toLowerCase())).size > 1) return { label: 'unclear', ...at, rule: 'The message says more than one thing about this' }
  return { label: 'confirmed', ...at, rule: 'Simple rules found one exact answer' }
}

/** Backup mode. No AI: it confirms only an exact page count or a named date, and asks about the rest. */
export function rulesOnly(message: string): Review {
  const nothing: Labelled = { label: 'open', quote: null, span: null, rule: 'Simple rules can’t read this point' }
  const points = DECISIONS.map(d => {
    const l = d.id === 'pages' ? look('pages', message, PAGES) : d.id === 'deadline' ? look('deadline', message, DATES, RELAXED.test(message)) : nothing
    return { ...decisionPoint(d, [], l, 'failed', 0), trace: { quoted: 0, total: 0, verdict: 'failed' as const, rule: l.rule } }
  })
  return { mode: 'rules', scope: 'website', readers: 0, points: withVagueWords(points, message) }
}
