import { markClashes } from './clash'
import { mentions } from './context'
import { DECISIONS } from './decisions'
import { isRange, type Labelled } from './label'
import { decisionPoint, withVagueWords } from './points'
import { ownWords } from './quoted'
import type { DecisionId, Review } from './types'

/** Any sign that the text asks for work. Without one, it is something else, such as a recipe. */
const ASKS = /\b(?:web\s?sites?|sites?|web\s?pages?|pages?|landing|online|shops?|stores?|e-?commerce|apps?|blogs?|portfolio|design\w*|redesign\w*|build\w*|develop\w*|creat\w+|need\w*|want\w*|require\w*|looking for|projects?|logos?|hosting|domain|wordpress|shopify)\b/i

function look(id: DecisionId, message: string): Labelled {
  const all = mentions(id, message)
  const mine = all.filter(m => !m.other)
  const first = mine[0] ?? all[0]
  if (!first) return { label: 'open', quote: null, span: null, rule: 'Simple rules found nothing about this' }
  const at = { quote: first.quote, span: first.span }
  if (!mine.length) return { label: 'unclear', ...at, rule: 'This may be about something else' }
  if (mine.some(m => isRange(id, m.quote))) return { label: 'unclear', ...at, rule: 'The client gave a range, not one answer' }
  if (new Set(mine.map(m => m.value)).size > 1) return { label: 'unclear', ...at, rule: 'The message says more than one thing about this' }
  if (mine.some(m => m.doubt)) return { label: 'unclear', ...at, rule: 'The sentence leaves room for doubt' }
  return { label: 'confirmed', ...at, rule: 'Simple rules found one exact answer' }
}

/** Backup mode. No AI: it confirms only an exact page count or a named date, and asks about the rest. */
export function rulesOnly(text: string): Review {
  const message = ownWords(text)
  const nothing: Labelled = { label: 'open', quote: null, span: null, rule: 'Simple rules can’t read this point' }
  const points = DECISIONS.map(d => {
    const l = d.id === 'pages' || d.id === 'deadline' ? look(d.id, message) : nothing
    return { ...decisionPoint(d, [], l, 'failed', 0), trace: { quoted: 0, total: 0, verdict: 'failed' as const, rule: l.rule } }
  })
  return { mode: 'rules', scope: ASKS.test(message) ? 'website' : 'not_a_request', readers: 0, points: withVagueWords(markClashes(points, message), message), ...(message !== text && { older: true }) }
}
