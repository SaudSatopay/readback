import type { Question } from './brief'
import { listed, quotedEnd } from './say'
import type { View } from './session'

export const STYLES = ['friendly', 'short', 'formal'] as const
export type Style = (typeof STYLES)[number]

/**
 * One person or a studio may send this, so it never says "we". It promises no price, date or work,
 * and it never says that everything is covered: Readback only checks its own list.
 */
const TEXT = {
  friendly: {
    first: (few: string) => `Hi, thanks for this. ${few} before the quote:`, again: (more: string) => `Hi, thanks for the answers. ${more}:`,
    few: ['One quick question', 'A few quick questions'], more: ['One more question', 'A few more questions'],
    end: 'These answers will help with the estimate. More questions may come up.',
    none: 'Hi, thanks for this. No further questions about the points checked so far.',
  },
  short: {
    first: (few: string) => `Hi, ${few} before the quote:`, again: (more: string) => `Hi, thanks. ${more}:`,
    few: ['one question', 'a few questions'], more: ['One more question', 'A few more questions'],
    end: 'Thanks!',
    none: 'Hi, thanks. No further questions about the points checked so far.',
  },
  formal: {
    first: (few: string) => `Hello,\n\nThank you for your message. ${few} to prepare an estimate:`,
    again: (more: string) => `Hello,\n\nThank you for your answers. ${more}:`,
    few: ['One more detail is needed', 'The following details are needed'], more: ['One more detail is needed', 'The following details are still needed'],
    end: 'Kind regards',
    none: 'Hello,\n\nThank you for your message. There are no further questions about the points checked so far.\n\nKind regards',
  },
} satisfies Record<Style, unknown>

/** The reply, from fixed wording. It never guesses the client's name or adds anything they didn't say. */
export function replyText(questions: Question[], style: Style, round = 1, changed: string[] = [], answers: { asked: string; answer: string }[] = []): string {
  const t = TEXT[style]
  const noted = changed.length ? `Noted the changes: ${listed(changed)}. ` : ''
  // What the user typed as an answer to the client's own question.
  const told = answers.map(a => `You asked ${quotedEnd(a.asked)} ${a.answer}`).join('\n')
  if (!questions.length) {
    const none = noted ? t.none.replace(/([Nn]o further|There are no)/, `${noted}$1`).replace(/\. no/, '. No') : t.none
    return told ? none.replace(/(\n\nKind regards)?$/, end => `\n\n${told}${end}`) : none
  }
  const i = questions.length === 1 ? 0 : 1
  const opening = round > 1 ? t.again(`${noted}${t.more[i]}`) : t.first(t.few[i])
  return `${opening}\n\n${questions.map((q, n) => `${n + 1}. ${q.text}`).join('\n')}\n\n${told && `${told}\n\n`}${t.end}`
}

/** The brief as plain text, for copying and downloading. */
export function briefToText(view: View): string {
  const tasks = view.checklist.filter(t => t.text.trim())
  return [
    'PROJECT BRIEF', '',
    ...view.rows.map(r => `${r.title}: ${r.value}${r.state === 'yours' ? ' (added by us)' : ''}`), '',
    'CHECKLIST', '',
    ...(tasks.length ? tasks.map(t => `[${t.done ? 'x' : ' '}] ${t.text}`) : ['Nothing confirmed yet.']), '',
    ...(view.questions.length ? ['STILL TO ASK', '', ...view.questions.map((q, i) => `${i + 1}. ${q.text}`), ''] : []),
  ].join('\n').trimEnd() + '\n'
}
