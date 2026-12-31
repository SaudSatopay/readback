import { z } from 'zod'
import { checkReply, type Heard, type Judged, type Known, type Missed } from './ai/check'
import { AiError, callClaude, READ_ONLY, READER_MODEL, wrap } from './ai/client'
import { today } from './ai/readers'
import { bareYes } from './brief'
import { holds, money, theirWords, undecided } from './change'
import { sentenceSpan } from './context'
import { decision, DECISIONS, PHOTOS_AND_LOGO, type Decision } from './decisions'
import { isRange, leadIn, onSubject } from './label'
import { mask } from './mask'
import { findQuote, locateQuote, trimEnd } from './match'
import { listMisfit, pageNames, pagesSaid } from './pages'
import { listed, wrote } from './say'
import { ownWords } from './quoted'
import { elsewhere, locate as findDetails, overlaps, statedPoint, theirQuestion, type Found } from './stated'
import type { Stated } from './ai/extract'
import type { Does, Point, Span } from './types'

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
/** `unused` marks the sentences that changed nothing, so that the user can see them. */
export interface ReplyRead { points: Point[]; unused: Span[] }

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

/** The client drops something. It stays in the brief as a limit, but nobody has to build it. */
const DROPPED = /^\W*(?:please |actually |and |then )*(?:no|forget|remove|drop|cancel|skip|leave out|don['’]?t(?! forget)|do not(?! forget)|we don['’]?t|we no longer)\b/i

interface Place { span: Span; quote: string; said: string; place: Span }
interface Draft { item: Heard; at: Place; /** Set for something new. */ found?: Found; build(does: Does, now: string | null): Point | null }

/** These settle a point, unless a brake holds them back. */
const SURE: Does[] = ['answers', 'same', 'adds', 'replaces', 'differs']
const trace = (does: Does, rule: string) => ({ quoted: 1, total: 1, verdict: SURE.includes(does) ? 'settles' as const : 'partly' as const, rule })
const AGREED = 'The client’s reply answers this, and the check agreed'

/**
 * How the brief writes a point after "adds" or "replaces": the model's wording when the client wrote every word of it.
 * Otherwise their own sentence, beside the old words when those still hold. A price or a number of pages never disappears.
 */
function rewritten(does: Does, now: string | null, before: string | null, quote: string, reply: string, isPages: boolean): { text?: string; joined?: boolean } {
  const text = theirWords(now, [before ?? '', reply], isPages && now ? [String(pageNames(now).length)] : [])
  // "Six is right" means nothing in a brief. A longer answer keeps the client's own words.
  if (does === 'answers') return text && quote.split(/\s+/).length < 5 && !bareYes(quote) ? { text } : {}
  if ((does !== 'adds' && does !== 'replaces') || !before) return {}
  const agreed = isPages ? [] : money(before), kept = money(text ?? quote)
  const lost = agreed.length > 0 && (does === 'adds' ? !agreed.every(a => kept.includes(a)) : !kept.length)
  if (text && !lost) return { text }
  return does === 'adds' || lost || (isPages && !pagesSaid(quote)) ? { joined: true } : {}
}

/** Polite words. A piece of the reply that holds nothing else needs no answer. */
const SMALL_TALK = new Set('hi hello hey dear sir madam ji team there all thanks thank you so much many a lot for the quick reply message again ok okay yes no yeah yep sure great good perfect nice cool fine sounds best kind warm regards cheers please talk speak soon have day and'.split(' '))
/** The pieces of the reply that no point used, split at commas and joining words. */
function leftOver(reply: string, used: Span[]): Span[] {
  const out: Span[] = []
  for (const m of reply.matchAll(/\S(?:(?!\n|(?<=[.!?;,])\s|\s(?:and|but)\s)[\s\S])*/gi)) {
    const span = { start: m.index, end: m.index + m[0].length }
    if (used.some(u => overlaps(u, span)) || (m[0].toLowerCase().match(/\p{L}+/gu) ?? []).every(w => SMALL_TALK.has(w))) continue
    const last = out.at(-1), between = last && reply.slice(last.end, span.start)
    if (last && !/[.!?\n]/.test(reply[last.end - 1] + between)) last.end = span.end
    else out.push(span)
  }
  return out
}

/** Only what the reply settles, without the sentences that changed nothing. */
export const readReply = async (input: ReplyInput, signal?: AbortSignal): Promise<Point[]> => (await readAnswer(input, signal)).points

const isNew = (id: string) => id.startsWith('new')

/** Reads the client's answer to our questions. Throws an AiError rather than guess. Spans point into the reply. */
export async function readAnswer({ reply, sent, extra, settled = [] }: ReplyInput, signal?: AbortSignal): Promise<ReplyRead> {
  const safe = ownWords(mask(reply))
  const read = await callClaude({
    model: READER_MODEL, system, schema: Answers, signal,
    user: [`Today is ${today()}.`, wrap('builder_message', sent), wrap('settled_points', settled.map(x => `${x.id}: ${x.words}`).join('\n')), wrap('extra_details', extra.map(e => `${e.id}: ${e.title}. ${e.words ? `So far: ${e.words}` : e.question}`).join('\n')), wrap('client_reply', safe)].join('\n\n'),
  })
  const before = (id: string) => settled.find(x => x.id === id)?.words ?? extra.find(x => x.id === id)?.words ?? null
  const locate = (quote: string | null): Place | null => {
    const found = quote ? locateQuote(safe, quote) : null
    if (!found) return null
    const place = sentenceSpan(safe, found), span = trimEnd(safe, found)
    return { span, quote: safe.slice(span.start, span.end), said: safe.slice(place.start, place.end).trim(), place }
  }

  function decided(d: Decision, answer: string | number | null, quote: string | null, asked: string | null = null): Draft[] {
    const at = locate(quote)
    // "Finished when a customer can book and pay" fits none of the three usual answers. The words still count.
    if (!at || (answer == null && d.id !== 'finished_when')) return []
    const value = typeof answer === 'number' ? String(Math.max(0, Math.round(answer))) : answer ?? '', old = before(d.id)
    const question = asked && findQuote(sent, asked) ? asked : null, yes = bareYes(at.quote)
    // "Yes" means nothing unless we know which question it answers.
    const lost = yes && (!question || question === PHOTOS_AND_LOGO)
    // "No online orders" says nothing about paying, in an answer as in the first message.
    if ((!yes && !old && !onSubject(d.id, leadIn(safe, at.span)) && !(question && onSubject(d.id, question))) || (lost && old)) return []
    return [{
      at,
      item: {
        id: d.id, point: d.title,
        // Name the answer. A bare "Yes" beside "Will nobody pay on the site?" can be read either way. A number of days can't be seen in "by 15 February", so it stays out.
        ...(question && d.id !== 'deadline' && { reading: `${d.title}: ${d.answers === 'number' ? d.show(value) : value.replace(/_/g, ' ')}` }),
        question: d.check(value), before: old, words: at.quote, ...(question && { asked: question }),
      },
      build: (does, now) => {
        const { text, joined } = rewritten(does, now, old, at.quote, safe, d.id === 'pages')
        const range = isRange(d.id, text ?? at.quote), misfit = d.id === 'pages' && text ? listMisfit(text) : null
        const sure = SURE.includes(does) && !range && !lost && !misfit
        const names = d.id === 'pages' && text ? pageNames(text) : []
        return {
          id: d.id, kind: 'decision', title: d.title, label: sure ? 'confirmed' : 'unclear', category: d.category === 'feature' && value === 'no' ? 'constraint' : d.category,
          quote: at.quote, span: at.span, answers: [], from: 'reply', does, said: at.said, place: at.place, value: names.length ? String(pagesSaid(text!)?.count ?? names.length) : value,
          ...(sure && text && { text }), ...(sure && joined && { joined }),
          question: sure ? null
            : misfit ? wrote(at.quote, `That gives ${misfit.names.length} pages: ${listed(misfit.names)}. Which ${misfit.said.count > misfit.names.length ? 'others ' : 'ones '}do you need?`)
            : old && d.id === 'deadline' ? wrote(at.quote, 'What is the new date?') : d.ask.unclear(at.quote),
          trace: trace(does, sure ? AGREED : lost ? 'We can’t tell which question this answers' : does === 'wish' ? 'The client isn’t sure yet, or sets a condition'
            : range ? 'The client gave a range, not one answer' : misfit ? 'The new number of pages doesn’t match the new list' : 'The client’s reply only partly answers this'),
        }
      },
    }]
  }
  function detail(id: string, quote: string | null): Draft[] {
    const look = id === 'look', e = extra.find(x => x.id === id), at = locate(quote)
    if (!at || (!look && !e)) return []
    const title = look ? 'Look and feel' : e!.title, old = before(id)
    return [{
      at,
      item: { id, point: title, before: old, words: at.quote, question: look ? 'Do these words name a website, brand or style the client likes?' : old ? `What does the client want for this: ${title}?` : e!.question },
      build: (does, now) => {
        const sure = SURE.includes(does), { text, joined } = rewritten(does, now, old, at.quote, safe, false)
        if (!sure && look && !old) return null
        return {
          id, kind: 'stated', title, label: sure ? 'confirmed' : 'unclear', category: look || ((does === 'replaces' || does === 'answers') && DROPPED.test(at.quote)) ? 'constraint' : null, quote: at.quote, span: at.span, answers: [], from: 'reply', value: '', does, said: at.said, place: at.place,
          ...(sure && text && { text }), ...(sure && joined && { joined }), question: sure ? null : wrote(at.quote, /Should this be included\?$/.test(e?.question ?? '') ? 'Should this be included?' : 'Could you say more about this?'), trace: trace(does, sure ? AGREED : 'The client’s reply only partly answers this'),
        }
      },
    }]
  }
  /** Something the brief doesn't have yet. */
  const fresh = (items: Stated['items'], prefix: string): Draft[] => findDetails(items, safe, prefix).map(f => {
    const at = locate(f.quote)!
    return {
      at, found: f,
      item: { id: f.id, point: f.title, before: null, words: f.quote, question: `Does the client ask for this, rule it out or hand it over: ${f.title}?` },
      build: does => {
        const p = statedPoint(f, SURE.includes(does) ? 'settles' : 'partly', safe, false)
        return { ...p, ...(DROPPED.test(f.quote) && { category: 'constraint' as const }), from: 'reply', value: '', does, said: at.said, place: at.place, ...(does === 'wish' && { question: wrote(f.quote, 'Should this be included?') }) }
      },
    }
  })

  const points: Known[] = [
    ...DECISIONS.map(d => ({ id: d.id, title: d.title, ...(d.answers !== 'number' && { options: d.answers }), ...(before(d.id) && { settled: before(d.id)! }) })),
    { id: 'look', title: 'Look and feel', ...(before('look') && { settled: before('look')! }) },
    ...extra.filter(e => e.id !== 'look').map(e => ({ id: e.id, title: e.title, ...(e.words && { settled: e.words }) })),
  ]
  let used: { id: string; span: Span; /** What the brief shows for it. */ shown: string; wish: boolean }[] = [], out: Point[] = []
  /** Turns judged words into points. Something new is left out only when the brief shows its words already. */
  const take = (drafts: Draft[], results: Record<string, Judged>) => {
    for (const { item, at, found, build } of drafts) {
      const { does, now } = results[item.id] ?? { does: 'failed', now: null }
      if (does === 'failed' || does === 'unrelated' || used.some(u => u.id === item.id)) continue
      const really = does !== 'same' && undecided(at.said, at.quote) ? 'wish' : does, wish = really === 'wish'
      // A maybe about a settled point is shown with its whole sentence.
      const span = wish && item.before ? at.place : at.span
      if (isNew(item.id) && (really === 'same' || used.some(u => (holds(u.shown, at.quote) && !(found && elsewhere(found, u.id))) || (wish && u.wish && overlaps(u.span, at.span))))) { used.push({ id: item.id, span, shown: '', wish }); continue }
      const point = build(really, now)
      if (!point) continue
      const shown = really === 'same' ? item.before ?? '' : point.text ?? (point.joined ? `${item.before} ${at.quote}` : at.quote)
      // Words first taken as something new belong to this point after all.
      const moved = isNew(item.id) ? [] : used.filter(u => isNew(u.id) && u.shown && holds(shown, u.shown)).map(u => u.id)
      used = used.filter(u => !moved.includes(u.id)); out = out.filter(p => !moved.includes(p.id))
      used.push({ id: item.id, span, shown, wish })
      out.push(point)
    }
  }
  /** The reader may give two quotes for one detail. They are judged as one piece, or the last one would win. */
  const together = (id: string) => {
    const spans = read.extra.filter(x => x.id === id).flatMap(x => locate(x.quote)?.span ?? [])
    return spans.length ? safe.slice(Math.min(...spans.map(x => x.start)), Math.max(...spans.map(x => x.end))) : null
  }
  const drafts = [
    ...DECISIONS.flatMap(d => decided(d, read[d.id].answer ?? null, read[d.id].quote, read[d.id].asked)),
    ...detail('look', read.look?.quote ?? null), ...[...new Set(read.extra.map(x => x.id))].filter(id => id !== 'look').flatMap(id => detail(id, together(id))),
    ...fresh(read.more ?? [], 'new'),
  ]
  const first = await checkReply({ reply: safe, sent, points, items: drafts.map(d => d.item) }, signal)
  if (first.failed) throw new AiError('check failed')
  take(drafts, first.results)

  // Words the reader overlooked or misfiled get their own check. If that fails, the user still sees them as unused.
  const late = first.missed.slice(0, 8).flatMap((m, i) => overlooked(m, i))
  function overlooked(m: Missed, i: number): Draft[] {
    if (used.some(u => u.id === m.id)) return []
    const d = decision(m.id)
    if (d) return decided(d, d.answers === 'number' ? pagesSaid(m.quote)?.count ?? 0 : d.answers.find(a => a === m.answer) ?? null, m.quote)
    if (m.id === 'look' || extra.some(e => e.id === m.id)) return detail(m.id, m.quote)
    return fresh([{ category: m.category, text: m.title, quote: m.quote }], `new-late-${i}`)
  }
  if (late.length) take(late, (await checkReply({ reply: safe, sent, points, items: late.map(d => d.item) }, signal)).results)

  // Questions to the user, unless a line already holds those words.
  for (const f of findDetails((first.asked ?? []).map(a => ({ category: 'constraint' as const, text: a.title, quote: a.quote })), safe, 'new-asked')) {
    if (used.some(u => overlaps(u.span, f.span) && !(u.id.startsWith('new') && !u.shown))) continue
    used.push({ id: f.id, span: f.span, shown: f.quote, wish: false })
    out.push({ ...theirQuestion(f), from: 'reply', value: '' })
  }
  return { points: out, unused: leftOver(safe, used.map(u => u.span)) }
}
