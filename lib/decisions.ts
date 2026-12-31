import type { Category, DecisionId } from './types'

export interface Decision {
  id: DecisionId
  title: string
  category: Category
  /** What a reader may answer: a whole number, or one of these values. */
  answers: 'number' | string[]
  /** The question as the AI readers see it. */
  reader: string
  /** What the checker is asked instead, when the reader's answer can't be checked from the words alone. */
  check?: string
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
const right = (plan: string) => `${plan}. Is that right?`
const wrote = (quote: string, then: string) => `You wrote “${quote}”. ${then}`
const yesNo = (answer: string) => (answer === 'yes' ? 'Yes' : 'No')

/** Array order is question priority. */
export const DECISIONS: Decision[] = [
  {
    id: 'deadline', title: 'Deadline', category: 'date', answers: 'number',
    reader: 'In how many calendar days from today must the finished site be delivered?',
    check: 'Do these words fix one date, or one exact period, for finishing this job?',
    guess: 'when they need it',
    show: a => n(a, 'day'),
    ask: {
      unclear: q => wrote(q, 'What date do you need this by?'),
      assumed: a => right(`We would plan to deliver in ${n(a, 'day')}`),
      open: 'What date do you need this by?',
    },
  },
  {
    id: 'pages', title: 'Pages', category: 'deliverable', answers: 'number',
    reader: 'How many pages will the site have in total?',
    guess: 'how many pages they need',
    show: a => n(a, 'page'),
    ask: {
      unclear: q => wrote(q, 'How many pages exactly, and which ones?'),
      assumed: a => right(`We would plan ${n(a, 'page')}`),
      open: 'Which pages do you need?',
    },
  },
  {
    id: 'payments', title: 'Payments', category: 'feature', answers: ['yes', 'no'],
    reader: 'Will visitors pay online on the site?',
    guess: 'whether they take payments',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you need to take payments on the site?'),
      assumed: a => right(a === 'yes' ? 'We would set up online payments' : 'We would plan no online payments'),
      open: 'Do you need to take payments on the site?',
    },
  },
  {
    id: 'text_by', title: 'Page text', category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who writes the text for the pages?',
    guess: 'who writes the text',
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will write the text?'),
      assumed: a => right(a === 'client' ? 'We would expect you to write the text' : 'We would write the text for you'),
      open: 'Who will write the text?',
    },
  },
  {
    id: 'photos_by', title: 'Photos and logo', category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who supplies the photos and logo?',
    check: 'Do these words say who supplies the photos?',
    guess: 'who supplies the photos',
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will supply the photos and logo?'),
      assumed: a => right(a === 'client' ? 'We would expect you to send the photos and logo' : 'We would find the photos and logo for you'),
      open: 'Who will supply the photos and logo?',
    },
  },
  {
    id: 'revisions', title: 'Rounds of changes', category: 'constraint', answers: 'number',
    reader: 'How many rounds of changes are included?',
    guess: 'how many changes they get',
    show: a => n(a, 'round'),
    ask: {
      unclear: q => wrote(q, 'How many rounds of changes do you expect?'),
      assumed: a => right(`We would plan ${n(a, 'round')} of changes`),
      open: 'How many rounds of changes do you expect?',
    },
  },
  {
    id: 'finished_when', title: 'Finished when', category: 'constraint',
    answers: ['client_approves', 'site_live', 'files_handed_over'],
    reader: 'What makes the job finished: the client approves it, the site is live, or the files are handed over?',
    check: 'Does the sentence with these words say what must be true for the whole job to count as finished?',
    guess: 'when this job is finished',
    show: a => ({ client_approves: 'Client approves', site_live: 'Site is live', files_handed_over: 'Files handed over' })[a] ?? a,
    ask: {
      unclear: q => wrote(q, 'What has to be true for you to call this finished?'),
      assumed: a => right(`We would call this finished when ${
        { client_approves: 'you approve it', site_live: 'the site is live', files_handed_over: 'we hand over the files' }[a] ?? 'you approve it'}`),
      open: 'What has to be true for you to call this finished?',
    },
  },
  {
    id: 'enquiry_form', title: 'Contact form', category: 'feature', answers: ['yes', 'no'],
    reader: 'Will the site have a contact or enquiry form?',
    guess: 'whether they want a contact form',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you need a contact form?'),
      assumed: a => right(a === 'yes' ? 'We would include a contact form' : 'We would not include a contact form'),
      open: 'Do you need a contact form?',
    },
  },
  {
    id: 'self_edit', title: 'Editing it later', category: 'feature', answers: ['yes', 'no'],
    reader: 'Must the client be able to edit the site without the builder after launch?',
    guess: 'who edits the site later',
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you want to edit the site yourself later?'),
      assumed: a => right(a === 'yes' ? 'We would set it up so you can edit it yourself' : 'We would make any later changes for you'),
      open: 'Do you want to edit the site yourself later?',
    },
  },
]

export const decision = (id: string) => DECISIONS.find(d => d.id === id)
