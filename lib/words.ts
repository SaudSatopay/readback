import { commonAnswer } from './answers'
import { decision } from './decisions'
import evidence from '@/data/evidence.json'
import type { Row } from './session'
import type { Point, Verdict } from './types'

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five']
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** The one sentence that explains a row. */
export function headline(r: Row): string {
  const p = r.point
  if (r.state === 'yours') return 'You filled this in. The client hasn’t said it.'
  if (r.state === 'confirmed') return p?.from === 'reply' ? 'The client said this in their reply.' : 'The client said this.'
  if (r.id === 'look') return 'These words mean different things to different people.'
  const d = decision(r.id)
  if (r.state === 'unclear') {
    const one = p && d && p.answers.length > 1 && new Set(p.answers.map(a => a.answer)).size === 1
    return one ? `The client’s words don’t settle this, yet all ${COUNT[p.answers.length].toLowerCase()} readers picked ${lower(d.show(p.answers[0].answer))}.` : 'The client’s words don’t settle this.'
  }
  if (!p || !d || !p.answers.length) return 'We found nothing about this in the message.'
  const same = new Set(p.answers.map(a => a.answer)).size === 1
  const all = COUNT[p.answers.length]?.toLowerCase() ?? p.answers.length
  return same ? `All ${all} readers guessed ${lower(d.show(commonAnswer(p)!))}. The client never said it.` : 'The readers guessed different things. The client never said.'
}
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

export function leftOut(id: string): string | null {
  const n = (evidence.leftOut as Record<string, number>)[id]
  return n === undefined ? null : `${n} of ${evidence.total} real requests left this out too.`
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
