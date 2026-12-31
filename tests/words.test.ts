import { expect, test } from 'vitest'
import type { Row } from '@/lib/session'
import { headline, painted } from '@/lib/words'

const row = (r: Partial<Row>) => ({ id: 'pages', title: 'Pages', state: 'unclear', ...r }) as Row
const answers = (id: string, ...a: string[]) => ({ id, kind: 'decision', label: 'open', answers: a.map(answer => ({ answer })) }) as unknown as Row['point']

test('the painted line says what is wrong with the client’s words', () => {
  expect(painted(row({ quote: '5–10 page' }))).toBe('“5–10 page” is a range.')
  expect(painted(row({ id: 'extra-1', quote: 'around 40 products' }))).toBe('“around 40 products” is a guess.')
  expect(painted(row({ id: 'budget', quote: 'Budget is around 30k' }))).toBe('“Budget is around 30k” is a guess.')
  expect(painted(row({ id: 'deadline', quote: 'ASAP' }))).toBe('“ASAP” is not a date.')
  expect(painted(row({ id: 'deadline', quote: 'by next Friday' }))).toBe('“by next Friday” needs a date.')
  expect(painted(row({ id: 'self_edit', quote: 'easy to update' }))).toBe('“easy to update” could mean anything.')
})
test('style words are opinions, and a long list of them stays off the road', () => {
  expect(painted(row({ id: 'look', quote: 'modern' }))).toBe('“modern” is an opinion.')
  expect(painted(row({ id: 'look', quote: 'simple, modern' }))).toBe('“simple” and “modern” are opinions.')
  expect(painted(row({ id: 'look', quote: 'clean, professional, elegant, trustworthy' }))).toBe('Those are opinions.')
})
test('a long quote stays on the tag', () => {
  expect(painted(row({ id: 'finished_when', title: 'Rounds of changes', quote: 'We open on 20 January, so it should be live by then' }))).toBe('Rounds of changes: still unclear.')
})
test('points nobody mentioned say so, also ones we have no line for', () => {
  expect(painted(row({ id: 'deadline', state: 'missing' }))).toBe('Nobody said when.')
  expect(painted(row({ id: 'something_new', state: 'missing' }))).toBe('Nobody said it.')
})
test('the explanation never claims more agreement or disagreement than there was', () => {
  expect(headline(row({ id: 'revisions', state: 'missing', point: answers('revisions', '2', '2', '2', '2', '2') }))).toBe('All five AI readers assumed 2 rounds.')
  expect(headline(row({ id: 'revisions', state: 'missing', point: answers('revisions', '2', '2', '2', '2', '3') }))).toBe('Our AI readers guessed differently: 4 assumed 2 rounds, 1 assumed 3 rounds.')
  expect(headline(row({ id: 'text_by', state: 'missing', point: answers('text_by', 'builder', 'builder', 'builder', 'builder', 'builder') }))).toBe('All five AI readers assumed you would do it.')
  expect(headline(row({ id: 'text_by', state: 'missing', point: answers('text_by', 'client', 'client', 'client', 'builder', 'builder') }))).toBe('Our AI readers guessed differently: 3 assumed the client would do it, 2 assumed you would do it.')
  expect(headline(row({ id: 'payments', state: 'missing', point: answers('payments', 'no', 'no', 'no', 'no', 'no') }))).toBe('All five AI readers assumed “no”.')
})
