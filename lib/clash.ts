/**
 * Two answers in one message: "our budget is 15k", and later "20k max". Each is a real quote, so each passes every other gate.
 * Plain code compares them. It can only lower a label and ask, never confirm. When two answers may be about different things, it stays quiet.
 */
import { sums } from './change'
import { mentions, OTHER_DATE, sentenceAt, sentenceSpan } from './context'
import { trimEnd } from './match'
import { quoted, quotedEnd } from './say'
import type { Point, Span } from './types'

interface Said { span: Span; value: string }
interface Place { quote: string; span: Span }
const inside = (a: Span, b: Span) => a.start >= b.start && a.end <= b.end
const apart = (a: Span, b: Span) => a.end <= b.start || b.end <= a.start

/** The first two places that give different answers, in different sentences. "15k to 20k" in one sentence is a range, not a clash. */
function rivals(said: Said[], message: string): [Span, Span] | null {
  for (const a of said) for (const b of said) if (a.span.start < b.span.start && a.value !== b.value && !inside(b.span, sentenceSpan(message, a.span))) return [a.span, b.span]
  return null
}

const BUDGET = /\bbudgets?\b|\b(?:can|will|want to|able to|willing to) (?:spend|pay|afford)\b/i
/** A sum that is a part of the job, an extra, or somebody else's money. */
const PART = /\b(?:per|each|every|monthly|yearly|annual\w*|a (?:month|year|page)|advance|deposit|upfront|hosting|domain|logo|maintenance|photo\w*|ads?|marketing|extra|additional|separate\w*|on top|plus|phase|later|first|second|half|balance|remaining|previous\w*|last|old|earlier|other|another|currently|quoted|stretch|increase|raise|if|or|maybe|might|perhaps|could)\b/i
function budgets(message: string): Said[] {
  return sums(message).flatMap(({ value, span }) => {
    const sentence = sentenceAt(message, span)
    return BUDGET.test(sentence) && !PART.test(sentence) && !/\?\s*$/.test(sentence) && sums(sentence).length === 1 ? [{ span, value: String(value) }] : []
  })
}

/** Pages that are added, come later, or belong to one part of the site. */
const SOME_PAGES = /\b(?:add|adds|more|extra|another|additional|later|plus|each|per|every|phase|first|second|max\w*|min\w*|draft|sample)\b/i
const pages = (message: string): Said[] => mentions('pages', message).filter(m => !m.other && !SOME_PAGES.test(sentenceAt(message, m.span)))

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'
const MONTH = `(?:${MONTHS.replace(/ /g, '|')})[a-z]*`
const LAST_DAY = new RegExp(`\\b(?:by|before|until|no later than)\\s+(?:the\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})|(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?)\\b(?:,?\\s+(?:19|20)\\d\\d\\b)?`, 'gi')
/** A date for a step on the way, not for the finished site. */
const ON_THE_WAY = /\b(?:draft|demo|preview|mock-?ups?|first|second|version|phase|beta|design|start|begin|event|open\w*|content|text)\b/i
const SITE = /\b(?:site|website|page|pages|shop|store|it|this|everything|live|launch\w*|ready|finish\w*|done|deliver\w*|complet\w*|deadline)\b/i
const dates = (message: string): Said[] => [...message.matchAll(LAST_DAY)].flatMap(m => {
  const span = { start: m.index, end: m.index + m[0].length }, sentence = sentenceAt(message, span)
  return SITE.test(sentence) && !ON_THE_WAY.test(sentence) && !OTHER_DATE.test(sentence) ? [{ span, value: `${Number(m[1] ?? m[4])} ${(m[2] ?? m[3]).slice(0, 3).toLowerCase()}` }] : []
})

const RULED_OUT = /\b(?:no|without|skip|(?:do|does) not (?:want|need|include|add)|(?:do|does)n['’]?t (?:want|need|include|add))\b/i
/** "We have no blog yet" tells what is, not what should be. */
const AS_IT_IS = /\b(?:have|has|had|got|yet|currently|now|today|later|first)\b/i
const PLAIN = new Set('we i you they us our my me the a an and also please do does not don t dont doesn doesnt no without skip want wants need needs would like must should include add have with for on in to of it this that is are any new site website'.split(' '))
const core = (quote: string) => [...new Set((quote.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !PLAIN.has(w)).map(w => (w.length > 3 ? w.replace(/s$/, '') : w)))].sort().join(' ')
/** A sentence that simply asks for something: "We need a blog". Not a question, a condition or somebody else's need. */
const ASKED_FOR = /^\W*(?:(?:and|also|please|then|plus)\s+)*(?:(?:we|i)\s+(?:also\s+|really\s+)?(?:need|want|would like)|(?:add|include)|(?:it|the (?:site|website)) (?:needs|must have|should have))\b/i
const sentences = (message: string): Place[] => [...message.matchAll(/[^.!?\n]+[.!?]?/g)].flatMap(m => {
  const lead = m[0].match(/^\s*/)![0].length, span = trimEnd(message, { start: m.index + lead, end: m.index + m[0].length })
  return /\?\s*$/.test(m[0]) || span.end <= span.start ? [] : [{ quote: message.slice(span.start, span.end), span }]
})
/**
 * The same thing asked for and ruled out. The AI may list only one side, so the message itself counts as well.
 * Only when nothing else differs: "an admin login" and "no customer login" agree.
 */
function opposites(points: Point[], message: string): { yes: Place; no: Place; lines: Point[] } | null {
  const stated = points.filter(p => p.kind === 'stated' && p.label === 'confirmed' && p.span && p.quote), all = sentences(message)
  const refused = (quote: string) => RULED_OUT.test(quote) && !AS_IT_IS.test(quote)
  for (const p of stated) {
    const mine: Place = { quote: p.quote!, span: p.span! }, no = refused(p.quote!), about = core(p.quote!)
    if (!about || (!no && RULED_OUT.test(p.quote!))) continue
    const fits = (x: Place) => apart(x.span, mine.span) && core(x.quote) === about
    const line = stated.find(x => x !== p && (no ? !RULED_OUT.test(x.quote!) : refused(x.quote!)) && fits({ quote: x.quote!, span: x.span! }))
    const other = line ? { quote: line.quote!, span: line.span! } : all.find(x => (no ? ASKED_FOR.test(x.quote) && !RULED_OUT.test(x.quote) && !AS_IT_IS.test(x.quote) : refused(x.quote)) && fits(x))
    if (other) return { yes: no ? other : mine, no: no ? mine : other, lines: line ? [p, line] : [p] }
  }
  return null
}

/** Words that say people pay on the site itself. An order or a cart alone says nothing about paying. */
const PAY_ONLINE = /\b(?:pay(?:s|ing)?|payments?)\s+(?:\w+\s+){0,2}?(?:online|on (?:the|our|this) (?:web)?site)\b|\bonline (?:payments?|checkout)\b/i
const REFUSED = /\b(?:no|not|never|without|cannot|(?:do|does|did|should|must|ca|wo)n['’]?t)\b/i
/** Not a decision for this site: a doubt, another time, or what the client pays the builder. */
const ELSEWHERE = /\b(?:maybe|perhaps|might|could|would|if|whether|later|used to|currently|now|today|at the moment|old|previous\w*|not (?:needed|required|necessary)|optional|(?:i|we)(?:['’]ll| will| can| must)? pay|pay you)\b/i
/** Two clauses that settle online payment in opposite ways: "no online payments", and "customers must pay online". */
function payments(message: string): [Place, Place] | null {
  const said = [...message.matchAll(/[^.!?\n]+[.!?]?/g)].filter(m => !/\?\s*$/.test(m[0])).flatMap(m => {
    const out: (Place & { no: boolean })[] = []
    let from = 0
    for (const cut of [...m[0].matchAll(/[,;:]\s*(?:(?:but|and|however|so)\s+)?|\s+(?:but|however|and)\s+/gi), null]) {
      const words = m[0].slice(from, cut?.index), lead = words.match(/^\s*/)![0].length, start = m.index + from + lead
      from = cut ? cut.index + cut[0].length : from
      if (!PAY_ONLINE.test(words) || ELSEWHERE.test(words)) continue
      const span = trimEnd(message, { start, end: start + words.length - lead })
      out.push({ quote: message.slice(span.start, span.end), span, no: REFUSED.test(words) })
    }
    return out
  })
  const other = said.find(x => x.no !== said[0].no)
  return other ? [said[0], other] : null
}

const RULE = 'The message gives two different answers'
function clash(p: Point, one: Place, two: Place, ask = 'Which one is right?'): Point {
  const [a, b] = one.span.start <= two.span.start ? [one, two] : [two, one]
  return {
    ...p, label: 'unclear', quote: a.quote, span: a.span, also: { quote: b.quote, span: b.span },
    question: `You wrote ${quoted(a.quote)} and also ${quotedEnd(b.quote)} ${ask}`, trace: { ...(p.trace ?? { quoted: 1, total: 1, verdict: 'partly' }), rule: RULE },
  }
}

/** Finds the points that the message answers twice, differently, and turns each pair into one open question. */
export function markClashes(points: Point[], message: string): Point[] {
  let out = points
  const at = (span: Span): Place => ({ quote: message.slice(span.start, span.end), span })

  for (const [id, said] of [['pages', pages(message)], ['deadline', dates(message)]] as const) {
    const two = rivals(said, message)
    // When the AI says the words are about something else, the point stays open and is asked openly.
    if (two) out = out.map(p => (p.id === id && (p.label === 'confirmed' || p.label === 'unclear') ? clash(p, at(two[0]), at(two[1])) : p))
  }

  const paying = payments(message)
  if (paying) {
    out = out.flatMap(p => {
      if (p.id === 'payments') return [clash(p, ...paying, 'Should visitors be able to pay on the site?')]
      // The same words as a line of their own would still look settled.
      return p.kind === 'stated' && !p.asks && p.span && PAY_ONLINE.test(p.quote ?? '') && paying.some(x => !apart(x.span, p.span!)) ? [] : [p]
    })
  }

  const money = rivals(budgets(message), message)
  if (money) {
    const holds = money.map(sum => out.filter(p => p.kind === 'stated' && !p.asks && p.span && inside(sum, p.span)))
    const [one, two] = money.map((sum, i): Place => {
      const own = holds[i][0], sentence = trimEnd(message, sentenceSpan(message, sum))
      const span = own && own.quote!.length <= 90 ? own.span! : sentence.end - sentence.start <= 90 ? sentence : sum
      return at(span)
    })
    const lines = holds.flat(), first = lines[0]
    const point = clash(first ?? { id: 'budget', kind: 'stated', title: 'Budget', label: 'unclear', category: 'constraint', quote: null, span: null, answers: [], question: null, trace: null }, one, two)
    out = first ? out.flatMap(p => (p === first ? [point] : lines.includes(p) ? [] : [p])) : [...out, point]
  }

  for (let pair = opposites(out, message); pair; pair = opposites(out, message)) {
    const { yes, no, lines } = pair, [first] = lines
    // The line is named after the thing itself, not after the wish or the refusal: "Blog".
    const name = lines.map(p => p.title).find(t => t.length <= 40 && !RULED_OUT.test(t) && !ASKED_FOR.test(t)) ?? (yes.quote.match(/[\p{L}\p{N}’'-]+/gu) ?? []).filter(w => core(w)).join(' ')
    const point = clash({ ...first, title: name[0].toUpperCase() + name.slice(1), category: 'feature' }, yes, no)
    out = out.flatMap(p => (p === first ? [point] : lines.includes(p) ? [] : [p]))
  }
  return out
}
