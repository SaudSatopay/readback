/**
 * Questions outside the ten decisions: a budget, hosting, and how a booking or a payment they asked for should work.
 * Many clients leave these out on purpose, so Readback never asks on its own:
 * the user adds one with a click. It then behaves like any other open point, in the brief, the reply and the client's answer.
 */
import { sums } from './change'
import type { Session } from './session'
import type { Point, Review } from './types'

interface Offer {
  id: string; title: string; question: string; web?: true
  /** True when a text already raises it. */
  raised(text: string): boolean
  /** Only offered when the client asked for this. */
  needs?(settled: Point): boolean
}
const wanted = (p: Point) => p.label === 'confirmed' && p.category !== 'constraint' && !/\b(?:no|not|without)\b|n['’]t\b/i.test(p.quote ?? '')
const OFFERS: Offer[] = [
  {
    id: 'booking_how', title: 'How booking works', question: 'When someone books, is it confirmed right away, or do you approve each booking first?',
    needs: p => wanted(p) && /\b(?:bookings?|appointments?|reservations?|reserve)\b/i.test(`${p.title} ${p.quote}`),
    raised: t => /\b(?:instant\w*|right away|straight away|automatic\w*|manual\w*|approv\w*|enquir\w*|inquir\w*|(?:i|we)(?:['’]ll| will)? (?:confirm|call|check)|booking requests?|calendly|cal\.com)\b/i.test(t),
  },
  {
    id: 'pay_how', title: 'Ways to pay', question: 'Which ways to pay do you want: UPI, cards or something else?',
    needs: p => wanted(p) && p.id === 'payments',
    raised: t => /\b(?:upi|g-?pay|google pay|apple pay|phonepe|paytm|razorpay|stripe|paypal|cards?|net ?banking|bank transfers?|cash|cod|payment link)\b/i.test(t),
  },
  { id: 'budget', title: 'Budget', question: 'What budget do you have in mind?', raised: t => /\b(?:budgets?|prices? for (?:this|the (?:job|site|website))|spend|afford)\b/i.test(t) || sums(t).length > 0 },
  { id: 'hosting', title: 'Domain and hosting', web: true, question: 'Do you already have a domain name and hosting?', raised: t => /\b(?:domains?|hosting|hosted|web host|servers?)\b/i.test(t) },
]
const added = (p: Point) => p.label === 'open' && p.kind === 'stated' && OFFERS.some(o => o.id === p.id)

/** What the user can still add, and what they have added. Nothing the client raised already. */
export function offers(s: Session): { id: string; title: string; on: boolean }[] {
  const { points, scope } = s.review
  return OFFERS.flatMap(o => {
    const own = points.find(p => p.id === o.id)
    if (own ? !added(own) || s.edits[o.id]?.trim() : (o.web && scope === 'other') || (o.needs && !points.some(o.needs)) || [s.message, ...points.map(p => p.quote ?? '')].some(o.raised)) return []
    return [{ id: o.id, title: o.title, on: !!own }]
  })
}

/** Adds the question and keeps its place in the reply, or takes it away again. */
export function toggleOffer(s: Session, id: string): Partial<Session> {
  const o = OFFERS.find(x => x.id === id)!, rest = (ids: string[]) => ids.filter(x => x !== id)
  const on = s.review.points.some(p => p.id === id)
  const point: Point = { id, kind: 'stated', title: o.title, label: 'open', category: 'constraint', quote: null, span: null, answers: [], question: o.question, trace: null }
  return {
    review: { ...s.review, points: on ? s.review.points.filter(p => p.id !== id) : [...s.review.points, point] },
    skipped: rest(s.skipped), pinned: on ? rest(s.pinned) : [...rest(s.pinned), id],
  }
}

/** The AI read the same message again. What the user had added comes along. */
export const withOffers = (review: Review, before: Session): Review => {
  const mine = before.review.points.filter(p => added(p) && !review.points.some(x => x.id === p.id))
  return mine.length ? { ...review, points: [...review.points, ...mine] } : review
}
