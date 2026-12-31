import type { Category, DecisionId } from './types'

export interface Decision {
  id: DecisionId
  title: string
  category: Category
  /** What a reader may answer: a whole number, or one of these values. */
  answers: 'number' | string[]
  /** The question as the AI readers see it. */
  reader: string
  /** What the second check is asked about the client's words, given a reader's answer. Same meaning as in our labelling guide. */
  check(answer: string): string
  /** Ends the sentence "You're about to guess …". */
  guess: string
  /** A reader's answer in plain words. */
  show(answer: string): string
  ask: {
    unclear(quote: string): string
    assumed(answer: string): string
    open: string
  }
}

const n = (count: string, one: string) => `${count} ${one}${count === '1' ? '' : 's'}`
/** A yes-or-no question about the job. It never says who "we" are, and never offers work for free. */
const right = (plan: string) => `${plan}. Is that right?`
const wrote = (quote: string, then: string) => `You wrote “${quote}”. ${then}`
const yesNo = (answer: string) => (answer === 'yes' ? 'Yes' : 'No')

/** A date or a period, even a soft one. Asking "what date?" after this would look careless. */
const GIVES_DATE = /\d|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\btomorrow\b|\b(?:one|two|three|four|five|six|next|this|end of the) (?:week|month)s?\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i

/** Array order is question priority. */
export const DECISIONS: Decision[] = [
  {
    id: 'deadline', title: 'Deadline', category: 'date', answers: 'number',
    reader: 'In how many calendar days from today must the finished site be delivered?',
    check: () => 'Do these words fix one date, or one exact period, for finishing this job?',
    guess: 'when they need it',
    show: a => n(a, 'day'),
    ask: {
      unclear: q => wrote(q, GIVES_DATE.test(q) ? 'Is that fixed, or can it move?' : 'What date do you need this by?'),
      assumed: a => right(`The site would be ready in ${n(a, 'day')}`),
      open: 'What date do you need this by?',
    },
  },
  {
    id: 'pages', title: 'Pages', category: 'deliverable', answers: 'number',
    reader: 'How many pages will the site have in total? If the client names pages, quote that list.',
    check: () => 'Do these words name the pages, or give one exact number of pages?',
    guess: 'how many pages they need',
    show: a => n(a, 'page'),
    ask: {
      unclear: q => wrote(q, 'How many pages exactly, and which ones?'),
      assumed: a => right(`The site would have ${n(a, 'page')}`),
      open: 'Which pages do you need?',
    },
  },
  {
    id: 'payments', title: 'Payments', category: 'feature', answers: ['yes', 'no'],
    reader: 'Will visitors pay online on the site, for example at a checkout or by donating?',
    check: a => (a === 'yes' ? 'Do these words say that people pay on the site, for example at a checkout or by a named way to pay? Selling online is not enough by itself.' : 'Do these words say that nobody pays on the site?'),
    guess: 'whether they take payments',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you need to take payments on the site?'),
      assumed: a => right(a === 'yes' ? 'People will pay on the site' : 'Nobody needs to pay on the site'),
      open: 'Do you need to take payments on the site?',
    },
  },
  {
    id: 'text_by', title: 'Page text', category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who writes the text for the pages?',
    check: a => (a === 'client' ? 'Do these words say that the client writes or sends the text, such as page text or product descriptions?' : 'Do these words say that the client needs someone else to write the text, such as page text or product descriptions?'),
    guess: 'who writes the text',
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will write the text?'),
      assumed: a => right(a === 'client' ? 'You will write the text for the pages' : 'You need someone to write the text for you'),
      open: 'Who will write the text?',
    },
  },
  {
    id: 'photos_by', title: 'Photos and logo', category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who supplies the photos and logo?',
    check: a => (a === 'client' ? 'Do these words say that the client has or sends the photos?' : 'Do these words say that the client needs someone else to find or make the photos?'),
    guess: 'who supplies the photos',
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will supply the photos and logo?'),
      assumed: a => right(a === 'client' ? 'You will send the photos and logo' : 'You need someone to find the photos and logo for you'),
      open: 'Who will supply the photos and logo?',
    },
  },
  {
    id: 'revisions', title: 'Rounds of changes', category: 'constraint', answers: 'number',
    reader: 'How many rounds of changes are included?',
    check: () => 'Do these words give one exact number of rounds of changes?',
    guess: 'how many changes they get',
    show: a => n(a, 'round'),
    ask: {
      unclear: q => wrote(q, 'How many rounds of changes do you expect?'),
      assumed: a => right(`The price would cover ${n(a, 'round')} of changes`),
      open: 'How many rounds of changes do you expect?',
    },
  },
  {
    id: 'finished_when', title: 'What counts as finished', category: 'constraint',
    answers: ['client_approves', 'site_live', 'files_handed_over'],
    reader: 'What makes the job finished: the client approves it, the site is live, or the files are handed over?',
    check: () => 'Do these words say what must be handed over, working or true for the whole job to count as finished?',
    guess: 'when this job is finished',
    show: a => ({ client_approves: 'Client approves', site_live: 'Site is live', files_handed_over: 'Files handed over' })[a] ?? a,
    ask: {
      unclear: q => wrote(q, 'What has to be true for you to call this finished?'),
      assumed: a => right(`The job is finished when ${
        { client_approves: 'you approve it', site_live: 'the site is live', files_handed_over: 'you have all the files' }[a] ?? 'you approve it'}`),
      open: 'What has to be true for you to call this finished?',
    },
  },
  {
    id: 'enquiry_form', title: 'Contact form', category: 'feature', answers: ['yes', 'no'],
    reader: 'Will the site have a contact or enquiry form?',
    check: a => (a === 'yes' ? 'Do these words ask for a contact, quote or enquiry form?' : 'Do these words say that the client wants no contact form?'),
    guess: 'whether they want a contact form',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you need a contact form?'),
      assumed: a => right(a === 'yes' ? 'The site needs a contact form' : 'The site doesn’t need a contact form'),
      open: 'Do you need a contact form?',
    },
  },
  {
    id: 'self_edit', title: 'Editing it later', category: 'feature', answers: ['yes', 'no'],
    reader: 'Must the client be able to edit the site without the builder after launch?',
    check: a => (a === 'yes' ? 'Do these words say that the client will edit, update or add things to the site themselves, or ask for an admin panel to do so?' : 'Do these words say that the client will not edit the site themselves?'),
    guess: 'who edits the site later',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you want to edit the site yourself later?'),
      assumed: a => right(a === 'yes' ? 'You want to edit the site yourself later' : 'You don’t need to edit the site yourself later'),
      open: 'Do you want to edit the site yourself later?',
    },
  },
]

export const decision = (id: string) => DECISIONS.find(d => d.id === id)
