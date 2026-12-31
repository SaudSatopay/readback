import { DECISIONS } from '../lib/decisions'
import { labelDecision, pickQuote } from '../lib/label'
import { findQuote } from '../lib/match'
import { decisionPoint, withVagueWords } from '../lib/points'
import type { DecisionId, Reading, Review, Verdict } from '../lib/types'

/** Made-up readings for the browser tests. They go through the real label rules. */
export const MESSAGE = `Hi! I need a simple 5–10 page website for my bakery, Crumb & Co. Core pages are Home, Menu, About and Contact, with a contact form. I will send the photos.

We open on 20 January, so it should be live by then. Make it modern and easy to update.

Thanks, Meera`

type Plan = [answers: (string | number)[], quote: string | null, verdict: Verdict]
const PLANS: Record<DecisionId, Plan> = {
  deadline: [[20, 20, 20, 20, 20], 'We open on 20 January, so it should be live by then', 'settles'],
  pages: [[5, 5, 5, 5, 5], '5–10 page website', 'settles'],
  payments: [['no', 'no', 'no', 'no', 'no'], null, 'failed'],
  text_by: [['client', 'client', 'builder', 'client', 'builder'], null, 'failed'],
  photos_by: [['client', 'client', 'client', 'client', 'client'], 'I will send the photos', 'settles'],
  revisions: [[2, 2, 2, 2, 2], null, 'failed'],
  finished_when: [['client_approves', 'site_live', 'client_approves', 'site_live', 'client_approves'], null, 'failed'],
  enquiry_form: [['yes', 'yes', 'yes', 'yes', 'yes'], 'a contact form', 'settles'],
  self_edit: [['yes', 'yes', 'yes', 'no', 'yes'], 'easy to update', 'partly'],
  logo: [['has_one', 'needs_one', 'has_one', 'has_one', 'needs_one'], null, 'failed'],
}
const READERS = ['freelancer', 'studio', 'shop', 'budget', 'agency'] as const

export function bakeryReview(): Review {
  const points = DECISIONS.map(d => {
    const [answers, quote, verdict] = PLANS[d.id]
    const readings: Reading[] = READERS.map((reader, i) => ({ reader, decision: d.id, answer: String(answers[i]), quote }))
    const quoted = readings.filter(r => r.quote && findQuote(MESSAGE, r.quote)).length
    return decisionPoint(d, readings, labelDecision(readings, MESSAGE, verdict), pickQuote(readings, MESSAGE) ? verdict : 'failed', quoted)
  })
  const at = findQuote(MESSAGE, 'Home, Menu, About and Contact')!
  points.push({
    id: 'stated-0', kind: 'stated', title: 'Core pages', label: 'confirmed', category: 'deliverable', quote: MESSAGE.slice(at.start, at.end), span: at,
    answers: [], question: null, trace: { quoted: 1, total: 1, verdict: 'settles', rule: 'The client states this, and the check agreed' },
  })
  return { mode: 'ai', scope: 'website', readers: 5, points: withVagueWords(points, MESSAGE) }
}
