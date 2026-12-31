/**
 * What clients write back, and what must happen to the brief. Used with the real AI by try-replies.mts.
 * Each case starts from a brief that is already settled, so only the answer is read. No case is special-cased in the app.
 */
import { DECISIONS, decision } from '../lib/decisions'
import { newSession, view, type Row, type Session } from '../lib/session'
import type { Point } from '../lib/types'

/** What one line must show: its state, and the words in it. `was` means the old answer is on record. `maybe` means a note and no change. */
interface Want { state?: Row['state']; value?: RegExp; not?: RegExp; updated?: boolean; maybe?: boolean }
export interface ReplyCase {
  id: string
  /** Settled before, by decision, or by title for other details. Null means still open. */
  before: Record<string, string | null>
  reply: string
  want: Record<string, Want>
  /** Some line must hold these words. */
  some?: RegExp[]
}

const settledPoint = (id: string, quote: string, i: number): Point => {
  const d = decision(id)
  return {
    id: d ? id : `stated-${i}`, kind: d ? 'decision' : 'stated', title: d?.title ?? id, label: 'confirmed', category: d?.category ?? 'constraint', quote, span: null, answers: [], question: null, trace: null,
    ...(d && { value: d.answers === 'number' ? quote.match(/\d+/)?.[0] ?? '1' : undefined }),
  }
}
/** The brief before the client answers. Every decision that isn't listed is open. */
export const start = (before: ReplyCase['before']): Session => newSession('m', {
  mode: 'ai', scope: 'website', readers: 5, points: [
    ...DECISIONS.map(d => (before[d.id] ? settledPoint(d.id, before[d.id]!, 0) : { ...settledPoint(d.id, '', 0), label: 'open' as const, quote: null, value: undefined, question: d.ask.open })),
    ...Object.entries(before).filter(([id, words]) => words && !decision(id)).map(([id, words], i) => settledPoint(id, words!, i)),
  ],
})

export function problems(c: ReplyCase, s: Session): string[] {
  const rows = view(s).rows, line = (k: string) => rows.find(r => r.id === k || r.title === k)
  return [
    ...Object.entries(c.want).flatMap(([k, w]) => {
      const r = line(k), shows = r?.state === 'confirmed' ? r.value : r?.quote ?? ''
      if (!r) return [`${k} is gone`]
      return [
        w.state && r.state !== w.state && `${k} is ${r.state} “${shows}”, not ${w.state}`,
        w.value && !w.value.test(shows) && `${k} says “${shows}”, not ${w.value}`, w.not && w.not.test(shows) && `${k} says “${shows}”`,
        w.updated !== undefined && r.updated !== w.updated && `${k} is ${w.updated ? 'not ' : ''}marked as updated`, w.maybe !== undefined && !!r.maybe !== w.maybe && `${k}: ${r.maybe ? 'an unexpected' : 'no'} note`,
      ].filter((x): x is string => !!x)
    }),
    ...(c.some ?? []).filter(x => !rows.some(r => x.test(`${r.title} ${r.value} ${r.quote ?? ''} ${r.maybe ?? ''}`))).map(x => `no line about ${x}`),
  ]
}

const P3 = 'Exactly 3 pages: Home, Menu and Contact', P4 = '4 pages', MARCH = 'Launch by 15 March 2027', B = 'Budget ₹40,000'
const taken = (value: RegExp): Want => ({ state: 'confirmed', updated: true, value }), kept = (value?: RegExp): Want => ({ state: 'confirmed', updated: false, value }), note = (value: RegExp): Want => ({ ...kept(value), maybe: true })

export const REPLIES: ReplyCase[] = [
  // Dates
  { id: 'from-to', before: { deadline: MARCH }, reply: 'Change the deadline from 15 March 2027 to 30 April 2027.', want: { deadline: { ...taken(/30 April/), not: /March/ } } },
  { id: 'instead-of', before: { deadline: MARCH }, reply: 'Instead of 15 March, please make it 30 April.', want: { deadline: { ...taken(/30 April/), not: /March/ } } },
  { id: 'extend', before: { deadline: MARCH }, reply: 'Please extend the deadline by two weeks.', want: { deadline: { state: 'unclear' } } },
  { id: 'still-right', before: { deadline: MARCH }, reply: 'Yes, 15 March 2027 is still right.', want: { deadline: kept(/15 March/) } },
  { id: 'other-date', before: { deadline: MARCH }, reply: 'We launch on 1 May.', want: { deadline: { state: 'unclear' } } },
  // Page lists
  { id: 'from-4-to-6', before: { pages: P4 }, reply: 'Please increase it from 4 to 6 pages.', want: { pages: taken(/6 pages/) } },
  { id: 'add-gallery', before: { pages: P3 }, reply: 'Please add a Gallery page.', want: { pages: taken(/4 pages: Home, Menu, Contact and Gallery/) } },
  { id: 'delete-menu', before: { pages: P3 }, reply: 'Delete the Menu page.', want: { pages: taken(/2 pages: Home and Contact/) } },
  { id: 'swap', before: { pages: P3 }, reply: 'Swap Menu for About.', want: { pages: { ...taken(/About/), not: /Menu/ } } },
  { id: 'to-catering', before: { pages: P3 }, reply: 'Please change the Menu page to Catering.', want: { pages: { ...taken(/Catering/), not: /Menu/ } } },
  { id: 'for-our-cakes', before: { pages: P3 }, reply: 'Replace the Menu page with a Gallery page for our cakes.', want: { pages: { ...taken(/3 pages: Home, Gallery and Contact/) } } },
  { id: '6-not-4', before: { pages: P4 }, reply: 'We now need 6 pages, not 4.', want: { pages: taken(/6 pages/) } },
  { id: 'polite-end', before: { pages: P3 }, reply: 'Make it 4 pages, adding About, thanks.', want: { pages: { ...taken(/4 pages: Home, Menu, Contact and About$/) } } },
  { id: 'one-more', before: { pages: P3 }, reply: 'Actually, please add one more page.', want: { pages: { state: 'unclear', not: /and more/ } } },
  { id: 'names-for-5', before: { pages: '5 pages' }, reply: 'The 5 pages: Home, About, Services, Gallery and Contact.', want: { pages: { state: 'confirmed', value: /Gallery/ } } },
  { id: 'dont-remove', before: { pages: '4 pages: Home, About, Services and Contact' }, reply: 'Please don’t remove the Services page.', want: { pages: kept(/Services/) } },
  { id: 'three-and-form', before: { pages: P3, enquiry_form: null }, reply: 'Yes, 3 pages, and add a contact form.', want: { pages: { ...kept(/3 pages: Home, Menu and Contact$/) }, enquiry_form: { state: 'confirmed' } } },
  { id: 'whatsapp', before: { pages: P3 }, reply: 'Please add WhatsApp chat.', want: { pages: kept(/3 pages/) }, some: [/WhatsApp/] },
  // Not decided yet
  { id: 'budget-allows', before: { pages: P4 }, reply: '6 pages if the budget allows.', want: { pages: note(/4 pages/) } },
  { id: 'once-approved', before: { pages: P4 }, reply: 'Once the budget is approved, make it 6 pages.', want: { pages: note(/4 pages/) } },
  { id: 'may-need', before: { pages: P4 }, reply: 'Actually, we may need 6 pages.', want: { pages: note(/4 pages/) } },
  { id: 'team-wants', before: { pages: P4 }, reply: 'Originally four, but the marketing team wants six pages.', want: { pages: note(/4 pages/) } },
  // Clear, although a word looks like doubt
  { id: 'provided', before: {}, reply: 'All text and photos will be provided by us.', want: { photos_by: { state: 'confirmed' }, text_by: { state: 'confirmed' }, logo: { state: 'missing' } } },
  { id: 'wife-and-i', before: { pages: P4 }, reply: 'My wife and I want 6 pages instead of 4.', want: { pages: taken(/6 pages/) } },
  { id: 'run-on', before: {}, reply: '5 pages, we will send photos, logo is ready, when can you start?', want: { pages: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' } } },
  { id: 'let-me-know', before: {}, reply: 'We will send the photos, let me know if you need anything else.', want: { photos_by: { state: 'confirmed' } } },
  { id: 'no-logo-either', before: {}, reply: 'We don’t have a logo either, please make one.', want: { logo: { state: 'confirmed' } } },
  // Plain statements that don't fit
  { id: 'dont-forget', before: { pages: P4 }, reply: 'Don’t forget the map. We need 6 pages.', want: { pages: { state: 'unclear' } }, some: [/map/i] },
  { id: 'four-rounds', before: { revisions: 'Include two rounds of revisions' }, reply: 'We expect 4 rounds of changes.', want: { revisions: { state: 'unclear' } } },
  { id: 'update-ourselves', before: { self_edit: 'we will not edit the site ourselves' }, reply: 'We will update the menu ourselves.', want: { self_edit: { state: 'unclear' } } },
  // Money
  { id: 'hosting-included', before: { pages: P4, Budget: B }, reply: 'Actually make it 6 pages, with hosting included in the budget.', want: { pages: taken(/6 pages/), Budget: { state: 'confirmed', value: /40,000/ } }, some: [/hosting/i] },
  { id: 'budget-same', before: { pages: P4, Budget: B }, reply: 'Make it 6 pages, but the budget stays the same.', want: { pages: taken(/6 pages/), Budget: { state: 'confirmed', value: /40,000/ } } },
  { id: 'hosting-on-top', before: { Budget: B }, reply: 'Hosting at ₹3,000 a year is on top of that.', want: { Budget: { state: 'confirmed', value: /40,000/ } }, some: [/3,000/] },
  { id: '40k', before: { Budget: B }, reply: 'Budget is 40k including hosting.', want: { Budget: { state: 'confirmed', value: /40/ } }, some: [/hosting/i] },
  { id: '6-for-50k', before: { pages: P4, Budget: B }, reply: 'Actually, 6 pages for ₹50,000.', want: { pages: taken(/6 pages/), Budget: taken(/50,000/) } },
  // New, or more of the same
  { id: 'no-online-orders', before: {}, reply: 'No online orders.', want: { payments: { state: 'missing' } }, some: [/online orders/i] },
  { id: 'form-asks-date', before: { enquiry_form: 'with a contact form' }, reply: 'The contact form should also ask for the event date.', want: { enquiry_form: { state: 'confirmed' } }, some: [/event date/] },
  { id: 'photos-on-20', before: { photos_by: 'We will send photos' }, reply: 'We will send the photos only on 20 February.', want: { photos_by: { state: 'confirmed' } }, some: [/20 February/] },
  { id: 'hindi', before: {}, reply: 'The site must also work in Hindi.', want: {}, some: [/Hindi/] },
  { id: '40-products', before: { finished_when: 'Finished when the site is live' }, reply: 'Finished means live and all 40 products uploaded.', want: { finished_when: { state: 'confirmed', value: /40 products/ } } },
  { id: 'cancel-form', before: { enquiry_form: 'with a contact form' }, reply: 'Please cancel the contact form.', want: { enquiry_form: { state: 'confirmed', updated: true } } },
  { id: 'you-take-photos', before: { photos_by: 'We will send photos' }, reply: 'After all, you take the photos, please.', want: { photos_by: { state: 'confirmed', updated: true } } },
  { id: 'newsletter', before: { Newsletter: 'Newsletter signup' }, reply: 'People subscribe with their email only.', want: { payments: { state: 'missing' }, Newsletter: { state: 'confirmed' } }, some: [/email only/] },
  { id: 'phone-deposits', before: { 'No online orders': 'No online orders' }, reply: 'We need online deposits for phone orders.', want: { 'No online orders': kept(/^No online orders$/), payments: { state: 'unclear' } } },
  // Answers that need their question, other languages, and nothing at all
  { id: 'numbered', before: {}, reply: '1. 20 February 2027. 2. Five pages. 3. No.', want: { deadline: { state: 'confirmed' }, pages: { state: 'confirmed' }, payments: { state: 'confirmed' } } },
  { id: 'hinglish', before: { pages: P4 }, reply: '4 nahi, 6 pages chahiye.', want: { pages: taken(/6 pages/) } },
  { id: 'thanks', before: { pages: P4 }, reply: 'Thanks, sounds good! Talk soon.', want: { pages: kept(/4 pages/), deadline: { state: 'missing' } } },
  { id: 'you-decide', before: {}, reply: 'Whatever you think is best for the pages and the logo.', want: { pages: { state: 'missing' }, logo: { state: 'missing' } } },
]
