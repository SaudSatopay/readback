/** Budget, and domain with hosting: outside the ten decisions, so the user adds them with one click. */
import { expect, test } from 'vitest'
import { offers, toggleOffer, withOffers } from '@/lib/also-ask'
import { MAX_QUESTIONS } from '@/lib/brief'
import { rulesOnly } from '@/lib/rules-only'
import { afterReply, newSession, view, type Session } from '@/lib/session'
import type { Point } from '@/lib/types'
import { painted } from '@/lib/words'

const BUDGET = 'What budget do you have in mind?', HOSTING = 'Do you already have a domain name and hosting?'
const start = (message: string): Session => newSession(message, rulesOnly(message))
const tap = (s: Session, id: string): Session => ({ ...s, ...toggleOffer(s, id) })
const names = (s: Session) => offers(s).map(o => `${o.title}${o.on ? ' (on)' : ''}`)

test('both are offered when the message says nothing about them, and neither is asked on its own', () => {
  const s = start('We need a website for our gym, quickly.')
  expect(names(s)).toEqual(['Budget', 'Domain and hosting'])
  expect(view(s).reply).not.toMatch(/budget|hosting/i)
})
test.each([
  ['We need a website. Budget is ₹40,000.', ['Domain and hosting']],
  ['We need a website for ₹40,000 please.', ['Domain and hosting']],
  ['We need a website. Can you do it under 15k?', ['Domain and hosting']],
  ['We need a website. You handle hosting.', ['Budget']],
  ['We need a website. Domain is with us, budget 40k.', []],
])('what the client already raised is not offered: %s', (m, left) => expect(names(start(m))).toEqual(left))

test('one click puts the question in the reply and a line in the brief, a second one takes both away', () => {
  const before = start('We need a website for our gym, quickly.'), on = tap(before, 'budget')
  expect(names(on)).toEqual(['Budget (on)', 'Domain and hosting'])
  expect(view(on).reply).toContain(BUDGET)
  expect(view(on).questions).toHaveLength(MAX_QUESTIONS)
  const row = view(on).rows.find(r => r.id === 'budget')!
  expect(row).toMatchObject({ title: 'Budget', state: 'missing', value: 'To be confirmed', asked: true, question: BUDGET })
  expect(painted(row)).toBe('Nobody said how much.')
  expect(view(tap(on, 'budget'))).toEqual(view(before))
})
test('both together still leave six questions, with the date and the pages first', () => {
  const v = view(tap(tap(start('We need a website for our gym, quickly.'), 'budget'), 'hosting'))
  expect(v.questions).toHaveLength(MAX_QUESTIONS)
  expect(v.questions.slice(0, 2).map(q => q.id)).toEqual(['deadline', 'pages'])
  expect(v.reply).toContain(BUDGET)
  expect(v.reply).toContain(HOSTING)
})
test('the client’s answer settles it, and it is not offered again', () => {
  const on = tap(start('We need a website for our gym, quickly.'), 'budget')
  const heard: Point = { id: 'budget', kind: 'stated', title: 'Budget', label: 'confirmed', category: 'constraint', quote: '₹40,000', span: null, answers: [], question: null, trace: null, from: 'reply', value: '', does: 'answers' }
  const s = { ...on, ...afterReply(on, [heard]) }
  expect(view(s).rows.find(r => r.id === 'budget')).toMatchObject({ state: 'confirmed', value: '₹40,000' })
  expect(names(s)).toEqual(['Domain and hosting'])
  expect(view(s).reply).not.toContain(BUDGET)
})
test('a budget that comes up in an answer on its own is not offered either', () => {
  const s = start('We need a website for our gym, quickly.')
  const heard: Point = { id: 'new-0', kind: 'stated', title: 'Budget', label: 'confirmed', category: 'constraint', quote: 'We have ₹40,000 for this', span: null, answers: [], question: null, trace: null, from: 'reply', value: '', does: 'answers' }
  expect(names({ ...s, ...afterReply(s, [heard]) })).toEqual(['Domain and hosting'])
})
/** A first message in which the client settled these points. */
const settled = (message: string, ...points: [id: string, title: string, quote: string, category?: Point['category']][]): Session => {
  const s = start(message)
  const made = points.map(([id, title, quote, category = 'feature']): Point => ({ id, kind: id === 'payments' ? 'decision' : 'stated', title, label: 'confirmed', category, quote, span: null, answers: [], question: null, trace: null }))
  return { ...s, review: { ...s.review, points: [...s.review.points.filter(p => !made.some(m => m.id === p.id)), ...made] } }
}
const HOW = 'When someone books, is it confirmed right away, or do you approve each booking first?', PAY = 'Which ways to pay do you want: UPI, cards or something else?'
test('a booking the client asked for brings a question about how it should work', () => {
  const s = settled('We need a website with online appointment booking.', ['stated-0', 'Online appointment booking', 'online appointment booking'])
  expect(names(s)[0]).toBe('How booking works')
  const on = tap(s, 'booking_how')
  expect(view(on).reply).toContain(HOW)
  expect(painted(view(on).rows.find(r => r.id === 'booking_how')!)).toBe('Nobody said how booking works.')
})
test('payments the client asked for bring a question about the ways to pay', () => {
  const s = settled('We need a website where people can pay online.', ['payments', 'Payments', 'people can pay online'])
  expect(names(s)[0]).toBe('Ways to pay')
  expect(view(tap(s, 'pay_how')).reply).toContain(PAY)
})
test.each<[string, Session]>([
  ['no booking at all', start('We need a website for our gym, quickly.')],
  ['they said how', settled('We need online booking. I approve every booking myself.', ['stated-0', 'Online booking', 'online booking'])],
  ['no bookings wanted', settled('We need a website. No online booking.', ['stated-0', 'No online booking', 'No online booking', 'constraint'])],
  ['a book shop', settled('We need a website that sells books.', ['stated-0', 'Book shop', 'sells books'])],
  ['payments ruled out', settled('We need a website. No online payments.', ['payments', 'Payments', 'No online payments', 'constraint'])],
  ['they named the way', settled('We need a website where people can pay by UPI.', ['payments', 'Payments', 'people can pay by UPI'])],
])('not offered: %s', (_, s) => expect(names(s).filter(n => /booking|pay/i.test(n))).toEqual([]))
test('a job that is no website is not asked about hosting', () => {
  const s = start('We need a website for our gym, quickly.')
  expect(names({ ...s, review: { ...s.review, scope: 'other' } })).toEqual(['Budget'])
})
test('a question that was added survives when the AI reads the message again', () => {
  const m = 'We need a website for our gym, quickly.', on = tap(start(m), 'budget')
  expect(withOffers(rulesOnly(m), on).points.map(p => p.id)).toContain('budget')
  expect(withOffers(rulesOnly(m), start(m))).toEqual(rulesOnly(m))
})
