import { DECISIONS, type Decision } from './decisions'
import type { Labelled } from './label'
import { overlaps } from './stated'
import type { Category, Point, Reading, Verdict } from './types'
import { findVague } from './vague'

/** The question that fits a label. It quotes the client or asks openly, and never repeats a reader's guess. */
function ask(d: Decision, l: Labelled) {
  if (l.label === 'confirmed') return null
  return l.question ?? (l.label === 'unclear' ? d.ask.unclear(l.quote!) : d.ask.open)
}

/** "No payments" is a limit on the job, not something to build. */
const category = (d: Decision, answers: Reading[], quote: string | null): Category =>
  d.category === 'feature' && answers.find(a => a.quote && quote)?.answer === 'no' ? 'constraint' : d.category

export function decisionPoint(d: Decision, answers: Reading[], l: Labelled, verdict: Verdict, quoted: number): Point {
  return {
    id: d.id, kind: 'decision', title: d.title, label: l.label, category: category(d, answers, l.quote),
    quote: l.quote, span: l.span, answers: answers.map(({ reader, answer }) => ({ reader, answer })),
    question: ask(d, l),
    trace: { quoted, total: answers.length, verdict, rule: l.rule },
  }
}

/**
 * "Launch by 15 March" settles the deadline and only touches on what "finished" means. Quoting it back for that second point
 * would sound as if we doubt the date, so we ask openly. The same goes for a date that is itself unclear: its own question quotes it.
 * The label stays Unclear.
 */
export const askedOpenly = (points: Point[]): Point[] => points.map(p => {
  const d = DECISIONS.find(x => x.id === p.id)
  return d && p.label === 'unclear' && p.quote && points.some(x => x !== p && x.kind === 'decision' && ((x.label === 'confirmed' && x.quote === p.quote) || (d.id === 'finished_when' && x.span && p.span && overlaps(x.span, p.span)))) ? { ...p, question: d.ask.open } : p
})

/**
 * Adds a point for each vague word. When the client gave no date, a word such as
 * "quickly" becomes the unclear wording behind the deadline instead.
 */
export function withVagueWords(points: Point[], message: string): Point[] {
  const words = findVague(message)
  const deadline = DECISIONS[0]
  const missing = points.find(p => p.id === 'deadline' && (p.label === 'assumed' || p.label === 'open'))
  const used = points.find(p => p.id === 'deadline')?.span
  const time = missing ? words.find(w => w.about === 'time') : words.find(w => used?.start === w.span.start && used.end === w.span.end)

  const settled = points.map(p => (!missing || p !== missing || !time ? p : {
    ...p, label: 'unclear' as const, quote: time.word, span: time.span, question: deadline.ask.unclear(time.word),
    trace: p.trace && { ...p.trace, rule: `“${time.word}” is not a date` },
  }))
  const vague = words.filter(w => w !== time).map((w, i): Point => ({
    id: `vague-${i}`, kind: 'vague', title: w.word, label: 'unclear', category: w.about === 'time' ? 'date' : null,
    quote: w.word, span: w.span, answers: [], question: null, trace: null,
  }))
  return [...settled, ...vague]
}
