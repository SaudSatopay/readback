import type { Question } from './brief'
import type { View } from './session'

export const STYLES = ['friendly', 'short', 'formal'] as const
export type Style = (typeof STYLES)[number]

const TEXT = {
  friendly: {
    first: (few: string) => `Hi, thanks for this. Before we quote, ${few}:`, again: (more: string) => `Hi, thanks for the answers. ${more}:`,
    few: ['one quick question', 'a few quick questions'], more: ['One more question', 'A few more questions'],
    end: 'Once we have this, we can send you a clear quote.',
    none: 'Hi, thanks for this. Your message covers everything we need, so we have no questions.',
  },
  short: {
    first: (few: string) => `Hi, ${few} before we quote:`, again: (more: string) => `Hi, thanks. ${more}:`,
    few: ['one question', 'a few questions'], more: ['One more question', 'A few more questions'],
    end: 'Thanks!',
    none: 'Hi, that covers everything. We have no questions.',
  },
  formal: {
    first: (few: string) => `Hello,\n\nThank you for your message. To prepare an accurate quote, we need ${few}:`,
    again: (more: string) => `Hello,\n\nThank you for your answers. ${more}:`,
    few: ['one more detail', 'the following details'], more: ['We need one more detail', 'We still need the following details'],
    end: 'Kind regards',
    none: 'Hello,\n\nThank you for your message. It covers everything we need, so we have no questions.\n\nKind regards',
  },
} satisfies Record<Style, unknown>

/** The reply, from fixed wording. It never guesses the client's name or adds anything they didn't say. */
export function replyText(questions: Question[], style: Style, round = 1): string {
  const t = TEXT[style]
  if (!questions.length) return t.none
  const i = questions.length === 1 ? 0 : 1
  const opening = round > 1 ? t.again(t.more[i]) : t.first(t.few[i])
  return `${opening}\n\n${questions.map((q, n) => `${n + 1}. ${q.text}`).join('\n')}\n\n${t.end}`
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
