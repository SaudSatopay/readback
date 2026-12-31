/**
 * The items of a list the client wrote, such as "Features:" with bullets below it. The AI names at most twelve requests
 * and may skip some, so plain code reads the list too. Each item still has to pass the same check before it counts.
 */
import { trimEnd } from './match'
import { overlaps, type Found } from './stated'

const BULLET = /^(\s*(?:[-*•–]|\d{1,2}[.)])\s+)(\S.*)$/
/** The line above a list. */
const ASKS = /\b(?:features?|functions?|functionality|requirements?|deliverables?|modules?|scope|must[- ]haves?)\b/i
/** Everyday words that introduce a list only when a colon follows: "we need:". */
const ASKS_WITH_COLON = /\b(?:include[sd]?|including|we (?:need|want)|i (?:need|want)|needs|should have|must have)\b[^:]*:$/i
/** Lists about something else: later plans, what the client sells, who they are, or the person they look for. */
const ABOUT_ELSE = /\b(?:pages?|nice[- ]to[- ]have|optional|future|later|phase|next|don['’]?t|do not|not|no|without|exclud\w*|services?|products?|listings?|templates?|categories|topics|about (?:us|me|you)|skills?|experience|candidate|freelancer|applicants?|qualifications?|proposals?|apply|questions?|acceptance|finished|criteria|examples?|references?)\b/i
const UNSURE = /\b(?:no|not|never|without|don['’]?t|maybe|perhaps|might|could|optional\w*|if possible|later|future|exclud\w*)\b|\?\s*$/i
/** "The landing page should include a …" says nothing about the thing itself. */
const LEAD_IN = /^(?:the |a |an )?(?:[\w-]+ ){0,3}(?:should|must|needs? to|will) (?:also )?(?:include|have|be able to|allow|support|show)\s+(?:a |an |the )?/i
/** Where a long item's name ends: "Booking calendar | with reminders for staff". */
const NAME_ENDS = /\s*[,:;(]|\s+(?:[-–—]|with|so|that|to|for|on|in|by|which|where|from|using|such as|including|and|or)\s/i
const MOST = 20

function nameOf(item: string): string {
  const own = item.replace(LEAD_IN, ''), cut = own.search(NAME_ENDS)
  return (cut > 0 ? own.slice(0, cut) : own).trim().split(/\s+/).slice(0, 6).join(' ')
}

export interface Listed extends Found { /** The heading and the item, which the check reads together. */ sentence: string }

/** Items that the AI didn't name, each with its exact place in the message. A list inside a list is left to the AI. */
export function listed(message: string, found: Found[]): Listed[] {
  const out: Listed[] = []
  let above = '', wanted = false, inner = Infinity
  for (const line of message.matchAll(/[^\n]+/g)) {
    const text = line[0], bullet = text.match(BULLET)
    if (!text.trim()) continue
    if (!bullet) {
      above = text.replace(/[*#_]/g, '').trim()
      wanted = !ABOUT_ELSE.test(above) && (ASKS_WITH_COLON.test(above) || (ASKS.test(above) && (/:$/.test(above) || /^\s*(?:#|\*\*)/.test(text) || above.split(/\s+/).length < 5)))
      inner = Infinity
      continue
    }
    const depth = text.search(/\S/)
    if (depth >= inner) continue
    inner = /:\s*$/.test(text) ? depth + 1 : Infinity
    if (!wanted || inner < Infinity || found.length + out.length >= MOST) continue
    const start = line.index + bullet[1].length, span = trimEnd(message, { start, end: line.index + text.trimEnd().length }), quote = message.slice(span.start, span.end)
    // A long bullet is a paragraph, which the AI reads better.
    if (!/\p{L}/u.test(quote) || quote.length > 120 || UNSURE.test(quote)) continue
    if ([...found, ...out].some(f => overlaps(f.span, span) || f.quote.toLowerCase() === quote.toLowerCase())) continue
    const name = nameOf(quote)
    out.push({ id: `listed-${out.length}`, category: 'feature', title: name, name, quote, span, sentence: `${above.slice(0, 120)} ${quote}` })
  }
  return out
}
