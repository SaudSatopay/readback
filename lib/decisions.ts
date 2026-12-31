import { wrote } from './say'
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
  /** Words a quote must contain before it can count here. "No online orders" is a real quote, but it says nothing about paying. */
  about?: RegExp
  /** A reader's answer in plain words. */
  show(answer: string): string
  /** Only makes sense for a website. Not asked when the job is something else. */
  web?: true
  /** Neutral questions for the client. A reader's guess never appears in them. */
  ask: { unclear(quote: string): string; open: string }
}

const n = (count: string, one: string) => `${count} ${one}${count === '1' ? '' : 's'}`
const yesNo = (answer: string) => (answer === 'yes' ? 'Yes' : 'No')

/** A date or a period, even a soft one. Asking "what date?" after this would look careless. */
const GIVES_DATE = /\d|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\btomorrow\b|\b(?:one|two|three|four|five|six|next|this|end of the) (?:week|month)s?\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i

/** Words about money changing hands. A cart, an order or an online shop is not enough. */
const PAYING = /\b(?:pay|pays|paying|paid|payments?|prepa\w+|deposits?|upi|g-?pay|phonepe|paytm|razorpay|stripe|paypal|(?:credit|debit) cards?|by card|cash|cod|donat\w+|purchas\w+|subscri\w+|invoices?|billing|refunds?)\b/i
const LOGO = /\blogos?\b|\bbrand(?:ing)?\b|\bbrand identity\b/i
/** Photos under any name, or everything at once. A logo alone is not a photo. */
const PHOTOS = /photo|pictur|image|\bpics?\b|visual|galler|footage|video|illustration|graphic|stock|content|material|asset|media|everything/i

/** Words about reaching the client through the site. "Book a class" is a feature of its own, not a contact form. */
const CONTACT = /\b(?:contact\w*|enquir\w*|inquir\w*|forms?|get(?:ting)? in touch|reach|messages?|call ?backs?|quotes?|quotations?|leads?|submit\w*|requests?|requesting)\b/i

/** Words about being done. "I need a new website for my bakery" says nothing about when the job ends. */
const FINISHING = /\b(?:finish|done|complet|final|hand(?:ed|ing|s)?[ -]?over|deliver|source code|files?|approv|sign[- ]?off|happy|satisf|accept|live|launch|work(?:s|ing)\b|ready|publish|domain|test|functional|over\b|running|once\b|when(?:ever)?\b|after\b|balance)/i

/** Array order is question priority. */
export const DECISIONS: Decision[] = [
  {
    id: 'deadline', title: 'Deadline', category: 'date', answers: 'number',
    reader: 'In how many calendar days from today must the finished site be delivered?',
    check: () => 'Do these words fix one date, or one exact period, for finishing this job?',
    show: a => n(a, 'day'),
    ask: {
      unclear: q => wrote(q, GIVES_DATE.test(q) ? 'Is that fixed, or can it move?' : 'What date do you need this by?'),
      open: 'What date do you need this by?',
    },
  },
  {
    id: 'pages', title: 'Pages', web: true, category: 'deliverable', answers: 'number',
    reader: 'How many pages will the site have in total? If the client names pages, quote that list.',
    check: () => 'Do these words name the pages, or give one exact number of pages?',
    show: a => n(a, 'page'),
    ask: {
      unclear: q => wrote(q, 'How many pages exactly, and which ones?'),
      open: 'Which pages do you need, and how many in total?',
    },
  },
  {
    id: 'payments', title: 'Payments', web: true, category: 'feature', answers: ['yes', 'no'],
    reader: 'Will visitors pay online on the site itself, for example by card, by UPI or as a donation? Ordering is not paying.',
    check: a => (a === 'yes' ? 'Do these words say that people pay on the site itself, such as by card, by UPI, as a deposit or as a donation? Ordering, a cart, selling online, a payment link sent separately or cash on delivery is not enough. Paying for something arranged elsewhere, such as over the phone, leaves open where people pay.' : 'Do these words say that nobody pays on the site? Ruling out online orders is about ordering, not about paying.'),
    about: PAYING,
    show: yesNo,
    ask: {
      unclear: q => wrote(q, PAYING.test(q) ? 'Should people pay on the site itself, or through a separate payment link?' : 'Should visitors be able to pay on the site?'),
      open: 'Should visitors be able to pay on the site?',
    },
  },
  {
    id: 'text_by', title: 'Page text', web: true, category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who writes the text for the pages?',
    check: a => (a === 'client' ? 'Do these words say that the client writes or sends the text, such as page text or product descriptions?' : 'Do these words say that the client needs someone else to write the text, such as page text or product descriptions?'),
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will write the text?'),
      open: 'Who will write the text?',
    },
  },
  {
    id: 'photos_by', title: 'Photos', category: 'responsibility', answers: ['client', 'builder'],
    reader: 'Who supplies the photos? If the client already has photos, the client does, also when the builder picks the best ones. A logo is asked about separately.',
    check: a => (a === 'client' ? 'Do these words say that the client has or sends the photos?' : 'Do these words say that the client needs someone else to find or make the photos?'),
    about: PHOTOS,
    show: a => (a === 'client' ? 'Client' : 'You'),
    ask: {
      unclear: q => wrote(q, 'Who will supply the photos?'),
      open: 'Who will supply the photos?',
    },
  },
  {
    id: 'revisions', title: 'Rounds of changes', category: 'constraint', answers: 'number',
    reader: 'How many rounds of changes are included?',
    check: () => 'Do these words give one exact number of rounds of changes?',
    show: a => n(a, 'round'),
    ask: {
      unclear: q => wrote(q, 'How many rounds of changes do you expect?'),
      open: 'How many rounds of changes do you expect?',
    },
  },
  {
    id: 'finished_when', title: 'What counts as finished', category: 'constraint',
    answers: ['client_approves', 'site_live', 'files_handed_over'],
    reader: 'What makes the job finished: the client approves it, the site is live, or the files are handed over?',
    check: () => 'Do these words say what must be handed over, working or true for the whole job to count as finished?',
    about: FINISHING,
    show: a => ({ client_approves: 'Client approves', site_live: 'Site is live', files_handed_over: 'Files handed over' })[a] ?? a,
    ask: {
      unclear: q => wrote(q, 'What has to be true for you to call this finished?'),
      open: 'What has to be true for you to call this finished?',
    },
  },
  {
    id: 'enquiry_form', title: 'Contact form', web: true, category: 'feature', answers: ['yes', 'no'],
    reader: 'Will the site have a contact or enquiry form?',
    check: a => (a === 'yes' ? 'Do these words ask for a contact, quote or enquiry form?' : 'Do these words say that the client wants no contact form?'),
    about: CONTACT,
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you need a contact form?'),
      open: 'Do you need a contact form?',
    },
  },
  {
    id: 'self_edit', title: 'Editing it later', web: true, category: 'feature', answers: ['yes', 'no'],
    reader: 'Must the client be able to edit the site without the builder after launch?',
    check: a => (a === 'yes' ? 'Do these words say that the client will edit, update or add things to the site themselves, or ask for an admin panel to do so?' : 'Do these words say that the client will not edit the site themselves?'),
    show: yesNo,
    ask: {
      unclear: q => wrote(q, 'Do you want to edit the site yourself later?'),
      open: 'Do you want to edit the site yourself later?',
    },
  },
  {
    id: 'logo', title: 'Logo', category: 'responsibility', answers: ['has_one', 'needs_one'],
    reader: 'Does the client already have a logo, or do they need one made? Photos are not a logo.',
    check: a => (a === 'has_one' ? 'Do these words say that the client already has a logo, or will send one?' : 'Do these words say that the client needs a logo made?'),
    about: LOGO,
    show: a => (a === 'has_one' ? 'They have one' : 'They need one'),
    ask: {
      unclear: q => wrote(q, 'Do you already have a logo?'),
      open: 'Do you already have a logo?',
    },
  },
]

export const decision = (id: string) => DECISIONS.find(d => d.id === id)

/** Photos and a logo share one question while both are open, so ten decisions still fit a short reply. */
export const PHOTOS_AND_LOGO = 'Who will supply the photos, and do you already have a logo?'
