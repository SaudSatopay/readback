import { decision } from './decisions'
import evidence from '@/data/evidence.json'
import { count, listed } from './say'
import type { Row } from './session'
import { isRange } from './label'
import type { DecisionId, Point, Verdict } from './types'
import { findVague } from './vague'

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five']
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const NOBODY: Record<string, string> = {
  deadline: 'Nobody said when.',
  pages: 'Nobody said how big.',
  payments: 'Nobody mentioned payments.',
  text_by: 'Nobody said who writes it.',
  photos_by: 'Nobody said who sends photos.',
  logo: 'Nobody mentioned a logo.',
  revisions: 'Nobody said how many changes.',
  finished_when: 'Nobody said what done means.',
  enquiry_form: 'Nobody mentioned a contact form.',
  self_edit: 'Nobody said who updates it.',
  budget: 'Nobody said how much.',
  hosting: 'Nobody mentioned hosting.',
  booking_how: 'Nobody said how booking works.',
  pay_how: 'Nobody said how to pay.',
}

/** A longer quote belongs on the tag, not on the road. */
export const LONG = 34

/** The painted headline for one point. */
export function painted(r: Row): string {
  if (r.state === 'confirmed') return 'They said it.'
  if (r.state === 'yours') return 'You filled this in.'
  if (r.state === 'missing') return NOBODY[r.id] ?? 'Nobody said it.'
  if (r.asksYou) return 'They asked you.'
  if (r.point?.also) return 'They said both.'
  const quote = r.quote ?? ''
  if (r.id === 'look') {
    const words = quote.split(', ')
    if (quote.length > LONG) return 'Those are opinions.'
    return `${listed(words.map(w => `“${w}”`))} ${words.length > 1 ? 'are opinions.' : 'is an opinion.'}`
  }
  if (quote.length > LONG) return `${r.title}: still unclear.`
  if (isDecision(r.id) && isRange(r.id, quote)) return `“${quote}” is a range.`
  if (r.id === 'deadline') return `“${quote}” ${findVague(quote).some(v => v.about === 'time') ? 'is not a date' : 'needs a date'}.`
  if (/\b(around|about|approximately|roughly|maybe|nearly|almost)\b.*\d/i.test(quote)) return `“${quote}” is a guess.`
  return `“${quote}” could mean anything.`
}
const isDecision = (id: string): id is DecisionId => decision(id) !== undefined

/** The one sentence that explains a row. */
export function headline(r: Row): string {
  const p = r.point
  if (r.state === 'yours') return 'You typed this. The client still hasn’t said it.'
  if (r.state === 'confirmed') return p?.from === 'reply' ? 'The client said this in their reply.' : 'The client said this.'
  if (r.asksYou) return 'Only you can answer this, and your reply doesn’t answer it yet.'
  if (r.id === 'look') return 'Everyone pictures something else. Ask for a site they like.'
  if (r.state === 'unclear' && p?.also) return 'The message says two different things. Only the client knows which one holds.'
  const guess = guessed(p)
  if (r.state === 'unclear') return guess ? `It leaves room for more than one answer. ${guess}` : 'It leaves room for more than one answer.'
  return guess ?? 'There is nothing about this in the message.'
}

/** What the AI readers assumed when they had to plan the job from the message alone. */
function guessed(p: Point | null): string | null {
  const d = p && decision(p.id)
  if (!d || p.answers.length < 2) return null
  const count = new Map<string, number>()
  for (const { answer } of p.answers) count.set(answer, (count.get(answer) ?? 0) + 1)
  const sorted = [...count].sort((x, y) => y[1] - x[1])
  if (sorted.length === 1) return `All ${COUNT[p.answers.length]?.toLowerCase() ?? p.answers.length} AI readers assumed ${assumed(d.show(sorted[0][0]))}.`
  return `Our AI readers guessed differently: ${sorted.map(([answer, n]) => `${n} assumed ${assumed(d.show(answer))}`).join(', ')}.`
}
/** An answer inside a sentence: 2 rounds, you would do it, “no”. */
const assumed = (s: string) => (/^\d/.test(s) ? s : s === 'You' ? 'you would do it' : s.startsWith('They ') ? `t${s.slice(1)}` : s === 'Client' ? 'the client would do it' : `“${s[0].toLowerCase()}${s.slice(1)}”`)

export function leftOut(id: string): string | null {
  const n = (evidence.leftOut as Record<string, number>)[id]
  return n === undefined ? null : `${n} of ${evidence.total} real requests leave this out too.`
}

/** What a client's answer did to the brief. */
export interface Outcome { settled: number; updated: number; reopened: number; added: number; maybe: number; /** The client's sentences that changed nothing, so that nothing is dropped without a word. */ unused: string[] }

export function outcome(o: Outcome): string {
  const said = [
    o.settled && `${count(o.settled, 'point', ['is', 'are'])} now settled.`,
    o.updated && `${count(o.updated, 'point', ['is', 'are'])} updated, so check if your price changes.`,
    o.reopened && `${count(o.reopened, 'point', ['changed and needs', 'changed and need'])} another look.`,
    o.added && `${count(o.added, 'new detail', ['is', 'are'])} in the brief.`,
    o.maybe && `${count(o.maybe, 'answer', ['is', 'are'])} only a maybe, so nothing changed there.`,
  ].filter(Boolean)
  return [...(said.length ? said : ['That answer didn’t settle any more points.']), 'Your reply asks what’s left.'].join(' ')
}

const VERDICT: Record<Verdict, string> = {
  settles: 'The quote settles the question',
  partly: 'The quote only partly answers the question',
  unrelated: 'The quote is about something else',
  failed: 'The check failed, so we treat this as unclear',
}

/** The steps behind one label, in order. */
export function traceLines(p: Point): { step: string; result: string }[] {
  const t = p.trace
  if (!t) return []
  if (!t.total) return [{ step: 'Simple rules', result: t.rule }]
  const source = p.from === 'reply' ? 'the reply' : 'the message'
  const lines = p.kind === 'decision' && !p.from ? [{ step: 'Readers', result: `${t.quoted} of ${t.total} quoted the client` }] : []
  if (!t.quoted) return [...lines, { step: 'Label', result: cap(t.rule) }]
  return [...lines,
    { step: 'Word match', result: `The quote is in ${source}, word for word` },
    { step: 'Second check', result: VERDICT[t.verdict] },
    { step: 'Label', result: cap(t.rule) },
  ]
}
