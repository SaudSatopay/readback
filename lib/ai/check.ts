import { z } from 'zod'
import type { Category, Does, Verdict } from '../types'
import { callClaude, CHECKER_MODEL, READ_ONLY, wrap } from './client'

export interface Item { id: string; question: string; answer: string; quote: string; /** The sentence around the quote. */ sentence?: string }

const Results = z.object({
  results: z.array(z.object({ id: z.string(), verdict: z.enum(['settles', 'partly', 'unrelated']) })),
})

const SYSTEM = `You check evidence. Each item has a question about a website job, an answer someone gave, the client's words they quoted for it, and the sentence those words came from. You see nothing else, on purpose.

Decide what the quoted words do, read inside their sentence. The sentence can complete their meaning, for example by saying what a date is for. It can also take them back, soften them, or show that they are about something else:
- settles: a careful builder could act on this answer. No other answer fits what the client wrote.
- partly: the words are about this question, but another answer would fit them too. Ranges, "about", "maybe", "soon" and "easy" are partly. So is anything the sentence softens, and any matter of taste, such as "classy": two builders would build two different things.
- unrelated: the words do not answer this question, or the sentence says the opposite, even if the answer sounds likely.

A nod at the end, such as "ok?" or "na?", doesn't make a statement a question.
When unsure between two, choose the weaker one. Return one result for every id.

${READ_ONLY}`

/** One call checks every quote. Anything that goes wrong comes back as "failed", never as proof. */
export async function checkQuotes(items: Item[], signal?: AbortSignal): Promise<Record<string, Verdict>> {
  const verdicts: Record<string, Verdict> = Object.fromEntries(items.map(i => [i.id, 'failed']))
  if (!items.length) return verdicts
  try {
    const { results } = await callClaude({
      model: CHECKER_MODEL, system: SYSTEM, user: wrap('client_quotes', JSON.stringify(items, null, 1)), schema: Results, signal,
    })
    for (const r of results) if (r.id in verdicts) verdicts[r.id] = r.verdict
  } catch { /* every id stays "failed" */ }
  return verdicts
}

const DOES = ['answers', 'same', 'adds', 'replaces', 'differs', 'wish', 'partly', 'unrelated'] as const

/** Words in the client's reply that someone filed under one point of the brief. */
export interface Heard { id: string; point: string; question: string; /** What the client settled before. */ before: string | null; words: string; /** The builder's question they answer. */ asked?: string; /** What the words were taken to mean. */ reading?: string }
/** One point of the brief, so that overlooked words can be filed too. */
export interface Known { id: string; title: string; options?: string[]; settled?: string }
export interface Judged { does: Does | 'failed'; now: string | null }
export interface Missed { id: string; title: string; category: Category; answer: string | null; quote: string }

const Judgement = z.object({
  results: z.array(z.object({ id: z.string(), does: z.enum(DOES), now: z.string().nullable() })),
  asked: z.array(z.object({ title: z.string(), quote: z.string() })),
  missed: z.array(z.object({ id: z.string(), title: z.string(), category: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility']), answer: z.string().nullable(), quote: z.string() })),
})

const JUDGE = `A web builder sent a client some questions, and the client replied. You check what the reply does to the brief.

You get the builder's message, the client's whole reply, the points of the brief, and items. Each item holds words from the reply that someone filed under one point. Someone else picked them, and may be wrong.

For each item, say what the words do to that one point. Read them in their place in the reply. Other parts of the same sentence may do something else, so judge only this point.
"before" is what the client settled earlier. "question" is what the words must show. "asked" is the builder's question they answer, and "reading" is what they were taken to mean. When "before" is filled, words that change it count too: "remove Services" changes a list of pages.

When before is null:
- answers: the words settle the point. A careful builder could act on them, and no other answer fits.
When before is filled:
- same: they repeat what is settled, in any words, and add nothing to it. Look at the whole sentence: "finished means live and all products uploaded" adds to "finished when live".
- adds: what was settled still holds, and the words add to it or limit it. "Hosting is on top of that" adds to a budget.
- replaces: the client knowingly decides something new. They announce it, name the old value beside the new one, or tell the builder to add, remove, swap, move or cancel something.
- differs: a plain statement that can't be true together with "before", with no sign that the client knows it is a change.
Always possible:
- wish: not decided yet. A maybe, a condition ("once the budget is approved"), a question, or what somebody else would like.
- partly: about this point, but it leaves room or must be worked out: a range, "about", "soon", "one more page" without its name, or "two weeks later" without a new date.
- unrelated: the words say nothing about this point, leave it as it was, or say the opposite of what the question needs. A question about the builder's price, time or way of working, such as "when can you start?", is unrelated to every point. A nod at the end, such as "ok?" or "na?", doesn't make a statement a question. So is a choice handed back, such as "you know best".
An item whose id starts with "new" may be something the brief doesn't have yet. If another point already says it, it is same.

When unsure between two, choose the one that changes less.

now: for adds and replaces, the whole point as it reads after this reply, as short as before. Use only words from "before" and from the reply. Keep every price. For pages, give only the number and every name you know, such as "4 pages: Home, Menu, Contact and About", without remarks about a page. For answers, use now only when the words mean nothing on their own, as in "six is right". Otherwise null.

missed: then read the reply once more, from start to end. List every request, limit, decision, date or answer that no item covers, however small. When one sentence holds two things, such as a new page and a button, and an item covers only one of them, list the other. Also list words that an item filed under the wrong point, such as "no online orders" under payments.
- id: the point it belongs to, or "new" when no point fits. Ordering is not paying. A payment, a deposit or a donation belongs to payments.
- title: a name of one to four words. category: deliverable for something to make, feature for something the site does, constraint for a limit or a rule. answer: one of the point's options, if it has any, else null.
- quote: one unbroken piece of the reply, copied character for character.
Leave out greetings, thanks, small talk, and choices handed back to the builder.

asked: questions the client asks the builder that need the builder's own answer, about price, time or how they work, such as "when can you start?" or "can you do it for 18k?". Asking for something extra on the site is not one of these. It belongs in missed. title is a short name, quote follows the same rule.

${READ_ONLY}`

/** One call judges the whole reply. If it fails, every item comes back as "failed", and nothing changes. */
export async function checkReply(input: { reply: string; sent: string; points: Known[]; items: Heard[] }, signal?: AbortSignal): Promise<{ results: Record<string, Judged>; missed: Missed[]; asked: { title: string; quote: string }[]; failed: boolean }> {
  const results: Record<string, Judged> = Object.fromEntries(input.items.map(i => [i.id, { does: 'failed', now: null }]))
  try {
    const got = await callClaude({
      model: CHECKER_MODEL, system: JUDGE, schema: Judgement, signal,
      user: [wrap('builder_message', input.sent), wrap('client_reply', input.reply), wrap('settled_points', JSON.stringify(input.points)), wrap('client_quotes', JSON.stringify(input.items, null, 1))].join('\n\n'),
    })
    for (const r of got.results) if (r.id in results) results[r.id] = { does: r.does, now: r.now }
    return { results, missed: got.missed, asked: got.asked, failed: false }
  } catch { return { results, missed: [], asked: [], failed: true } }
}
