import { expect, test } from 'vitest'
import { count, listed, quoted, quotedEnd, wrote } from '@/lib/say'

test('a quote never keeps the full stop it came with', () => {
  expect(quoted('Replace the old deadline with 30 April 2027.')).toBe('“Replace the old deadline with 30 April 2027”')
  expect(wrote('5–10 pages', 'How many?')).toBe('You wrote “5–10 pages”. How many?')
  expect(quotedEnd('Can you do it in 2 weeks?')).toBe('“Can you do it in 2 weeks?”')
})
test('verbs agree with their number', () => {
  expect([0, 1, 3].map(n => count(n, 'point', ['is', 'are']))).toEqual(['0 points are', '1 point is', '3 points are'])
  expect(count(3, 'point', ['needs', 'need'])).toBe('3 points need')
})
test('lists', () => expect([[], ['a'], ['a', 'b'], ['a', 'b', 'c']].map(listed)).toEqual(['', 'a', 'a and b', 'a, b and c']))
