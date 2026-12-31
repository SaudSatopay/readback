import { z } from 'zod'
import { checkQuotes, type Item } from './ai/check'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './ai/client'
import { today } from './ai/readers'
import { bareYes } from './brief'
import { changeIn } from './change'
import { sentenceAt, sentenceSpan } from './context'
import { DECISIONS, PHOTOS_AND_LOGO, type Decision } from './decisions'
import { isRange, onSubject } from './label'
import { mask } from './mask'
import { findQuote, locateQuote } from './match'
import { nextPages, pageNames, pagesSaid } from './pages'
import { quoted } from './say'
import { ownWords } from './quoted'
import { INEXACT, locate as findDetails, overlaps, statedPoint, wholeJob } from './stated'
import type { Stated } from './ai/extract'
import type { Point } from './types'

/** A detail the client mentioned, such as "some booking thing" or a budget. `words` holds what they settled about it, if anything. */
export interface Extra { id: string; title: string; question: string; words?: string }
/** A decision the client already settled, so that "add About" can be understood. */
export interface Settled { id: string; words: string }
export interface ReplyInput {
  /** What the client wrote back. */
  reply: string
  /** The message the user really sent, so "2. yes" points to the right question. */
  sent: string
  extra: Extra[]
  settled?: Settled[]
}

const words = z.string().nullable()
interface Answer { answer?: string | number | null; quote: string | null; asked?: string | null }
const Answers = z.object({
  ...Object.fromEntries(DECISIONS.map(d => [d.id, z.object({
    answer: (d.answers === 'number' ? z.number() : z.enum(d.answers as [string, ...string[]])).nullable(), quote: words, asked: words,
  })])),
  look: z.object({ quote: words }),
  extra: z.array(z.object({ id: z.string(), quote: z.string() })),
  more: z.array(z.object({ category: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility']), text: z.string(), quote: z.string() })),
}) as unknown as z.ZodType<Record<string, Answer> & { extra: { id: string; quote: string }[]; more?: Stated['items'] }>

const system = `A web builder sent a client some questions. You read the client's reply, sentence by sentence, so that nothing in it is missed.

For each point, give the client's answer and the words that give it. Use null when the reply does not settle it.
- "Yes" or "ok" answers the question it replies to. Match numbered answers to numbered questions.
- Handing the choice back, such as "whatever you think", is not an answer.
- quote: one unbroken piece of the client's reply, copied character for character. Never quote the builder.
- asked: the builder's question it answers, copied character for character from the builder's message, or null.

Points:
${DECISIONS.map(d => `- ${d.id}: ${d.reader} ${d.answers === 'number' ? 'A whole number.' : `One of: ${d.answers.join(', ')}.`}`).join('\n')}
- look: words that name a website, brand or style the client likes.
- extra: for each extra detail listed, the words in the reply that explain it, change it or limit it. Leave it out when there are none.
- more: anything else the client asks for, rules out or hands over in this reply, which no point and no extra detail covers. text is a short name of one to four words. Leave it empty when there is nothing.

settled_points lists what the client settled before. When the reply changes one of them, give the new answer and the words that change it. For pages, the answer is the new total: if the client adds, swaps or removes pages, work it out from the settled list. When the reply doesn't touch a settled point, use null.

${READ_ONLY}`

/** Reads the client's answer to our questions. Throws an AiError rather than guess. Spans point into the reply. */
export async function readReply({ reply, sent, extra, settled = [] }: ReplyInput, signal?: AbortSignal): Promise<Point[]> {
  const safe = ownWords(mask(reply))
  const read = await callClaude({
    model: READER_MODEL, system, schema: Answers, signal,
    user: [`Today is ${today()}.`, wrap('builder_message', sent), wrap('settled_points', settled.map(x => `${x.id}: ${x.words}`).join('\n')), wrap('extra_details', extra.map(e => `${e.id}: ${e.title}. ${e.words ? `So far: ${e.words}` : e.question}`).join('\n')), wrap('client_reply', safe)].join('\n\n'),
  })
  const locate = (quote: string | null) => {
    const span = quote ? locateQuote(safe, quote) : null
    if (!span) return null
    const own = sentenceSpan(safe, span), before = safe.slice(0, own.start).trimEnd(), after = safe.slice(own.end)
    const last = before ? sentenceAt(safe, { start: before.length - 1, end: before.length }) : ''
    const sentence = safe.slice(own.start, own.end).trim()
    return { span, quote: safe.slice(span.start, span.end), sentence, change: changeIn(sentence, last), near: [last, sentence, after.match(/^\s*[^.!?\n]*[.!?]?/)?.[0] ?? ''].join(' ').trim() }
  }

  const drafts: { item: Item; build: (verdict: 'settles' | 'partly') => Point | null }[] = []
  const trace = (verdict: 'settles' | 'partly', rule: string) => ({ quoted: 1, total: 1, verdict, rule })
  const answered = 'The client’s reply answers this, and the check agreed'

  const before = (id: string) => settled.find(x => x.id === id)?.words ?? ''
  // Words about paying belong to payments. The AI reader sometimes files "deposits for phone orders" under a rule about orders.
  const money = (id: string) => { const e = extra.find(x => x.id === id); return !e?.words || onSubject('payments', `${e.title} ${e.words}`) || /budget|price|cost|fee|\d/i.test(`${e.title} ${e.words}`) }
  const strays = read.extra.filter(x => !money(x.id) && onSubject('payments', x.quote))
  if (strays.length) {
    read.extra = read.extra.filter(x => !strays.includes(x))
    if (!read.payments.quote) read.payments = { answer: /\b(?:no|not|never|without|don['’]?t)\b/i.test(strays[0].quote) ? 'no' : 'yes', quote: strays[0].quote, asked: null }
  }
  // A wish about the pages belongs to the pages, wherever the reader put it.
  const wish = before('pages') && !read.pages.quote ? read.more?.find(x => pagesSaid(x.quote) && locate(x.quote)?.change === 'maybe') : undefined
  if (wish) { read.pages = { answer: pagesSaid(wish.quote)!.count, quote: wish.quote, asked: null }; read.more = read.more!.filter(x => x !== wish) }
  // "Remove Services" is easy to overlook. When we know the page list, code can hear it too.
  const known = pageNames(before('pages'))
  /** A change is judged against what it changes. "Forget the form" and "remove Services" say little by themselves. */
  const ask = (d: Decision, value: string, at: { sentence: string; change?: string }) => {
    const was = before(d.id)
    if (!was || !(at.change === 'replace' || (d.id === 'pages' && nextPages(known, at.sentence)))) return d.check(value)
    return `So far the client wanted ${quoted(was)}. ${d.id === 'pages' ? 'Do these words clearly change which pages there are, or how many?' : d.check(value)}`
  }
  if (known.length && !read.pages.quote) {
    const said = safe.match(/[^.!?\n]+[.!?]?/g)?.map(x => x.trim()).find(x => nextPages(known, x))
    if (said) read.pages = { answer: nextPages(known, said)!.length, quote: said, asked: null }
  }

  for (const d of DECISIONS) {
    const { answer, quote, asked } = read[d.id]
    const at = locate(quote)
    if (!at || answer == null) continue
    const value = typeof answer === 'number' ? String(Math.max(0, Math.round(answer))) : answer
    const question = asked && findQuote(sent, asked) ? asked : null
    // "Yes" means nothing unless we know which question it answers.
    const lost = bareYes(at.quote) && (!question || question === PHOTOS_AND_LOGO)
    const range = isRange(d.id, at.quote), maybe = at.change === 'maybe'
    // "No online orders" says nothing about paying, in an answer as in the first message.
    if (!bareYes(at.quote) && !onSubject(d.id, at.quote) && !(question && onSubject(d.id, question))) continue
    drafts.push({
      // Name the point in the answer. A bare "Yes" beside "Nobody needs to pay on the site, is that right?" can be read either way.
      item: {
        id: d.id, quote: at.quote, sentence: at.sentence,
        question: `${ask(d, value, at)}${question ? ` The client was answering this question: “${question}”` : ''}`,
        // A number of days can't be seen in "by 15 February", so it stays out.
        answer: question && d.id !== 'deadline' ? `yes, ${d.title}: ${d.answers === 'number' ? d.show(value) : value.replace(/_/g, ' ')}` : 'yes',
      },
      build: verdict => {
        const settled = verdict === 'settles' && !range && !lost && !maybe
        return {
          id: d.id, kind: 'decision', title: d.title, label: settled ? 'confirmed' : 'unclear', category: d.category === 'feature' && value === 'no' ? 'constraint' : d.category,
          quote: at.quote, span: at.span, answers: [], question: settled ? null : d.ask.unclear(at.quote), from: 'reply', value,
          ...(at.change && { change: at.change }), said: at.sentence, near: at.near,
          trace: trace(verdict, settled ? answered : lost ? 'We can’t tell which question this answers' : maybe ? 'The client isn’t sure yet, or sets a condition' : range ? 'The client gave a range, not one answer' : 'The client’s reply only partly answers this'),
        }
      },
    })
  }
  const details = [
    { id: 'look', title: 'Look and feel', question: 'Which website, brand or style does the client like?', quote: read.look?.quote ?? null },
    ...read.extra.flatMap(x => { const e = extra.find(y => y.id === x.id); return e ? [{ ...e, quote: x.quote }] : [] }),
  ]
  const answers = DECISIONS.flatMap(d => locate(read[d.id].quote)?.span ?? [])
  for (const e of details) {
    const at = locate(e.quote)
    if (!at) continue
    const so = 'words' in e ? e.words : undefined, maybe = at.change === 'maybe'
    // A sentence that answers one of our points is not also a change to a settled detail.
    if (so && answers.some(a => overlaps(a, at.span))) continue
    drafts.push({
      item: { id: e.id, question: so ? `Do these words change, limit or add to what the client said about ${e.title}, which was “${so}”?` : e.question, answer: so ? 'yes' : at.quote, quote: at.quote, sentence: at.sentence },
      build: verdict => verdict !== 'settles' || (maybe && !so) ? null : {
        ...(at.change && { change: at.change }), said: at.sentence,
        id: e.id, kind: 'stated', title: e.title, label: maybe ? 'unclear' : 'confirmed', category: e.id === 'look' ? 'constraint' : null, quote: at.quote, span: at.span,
        answers: [], question: null, from: 'reply', value: '', trace: trace(verdict, answered),
      },
    })
  }

  // Anything new, unless one of the points or details above already covers those words.
  const covered = [...DECISIONS.map(d => read[d.id].quote), read.look?.quote ?? null, ...read.extra.map(x => x.quote)].flatMap(q => locate(q)?.span ?? [])
  for (const f of findDetails(read.more ?? [], safe, 'new')) {
    if (wholeJob(f.quote) || covered.some(c => overlaps(c, f.span))) continue
    const at = locate(f.quote)!
    drafts.push({
      item: { id: f.id, question: `Does the client ask for this: ${f.title}?`, answer: 'yes', quote: f.quote, sentence: at.sentence },
      build: verdict => ({ ...statedPoint(f, verdict, safe, at.change === 'maybe' || INEXACT.test(f.quote)), from: 'reply', value: '' }),
    })
  }

  const verdicts = await checkQuotes(drafts.map(d => d.item), signal)
  if (drafts.length && drafts.every(d => (verdicts[d.item.id] ?? 'failed') === 'failed')) throw new AiError('check failed')
  return drafts.flatMap(d => {
    const verdict = verdicts[d.item.id] ?? 'failed'
    const point = verdict === 'unrelated' ? null : d.build(verdict === 'settles' ? 'settles' : 'partly')
    return point ? [point] : []
  })
}
