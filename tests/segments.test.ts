import { expect, test } from 'vitest'
import { segments } from '@/lib/segments'
import type { Label, Point } from '@/lib/types'

const p = (id: string, start: number, end: number, label: Label): Point =>
  ({ id, kind: 'decision', title: id, label, category: null, quote: 'x', span: { start, end }, answers: [], question: null, trace: null })
const cut = (m: string, ...points: Point[]) => segments(m, points).map(s => [s.text, s.point?.id ?? null])

test('splits the message around its quotes and loses nothing', () => {
  const m = 'a simple 6 page site by Friday.'
  expect(cut(m, p('vague-0', 2, 8, 'unclear'), p('pages', 9, 15, 'confirmed'), p('deadline', 21, 30, 'confirmed'))).toEqual([
    ['a ', null], ['simple', 'vague-0'], [' ', null], ['6 page', 'pages'], [' site ', null], ['by Friday', 'deadline'], ['.', null],
  ])
})
test('where quotes overlap, the unclear one shows', () => {
  const m = 'a simple page site'
  expect(cut(m, p('pages', 0, 13, 'confirmed'), p('vague-0', 2, 8, 'unclear'))).toEqual([
    ['a ', 'pages'], ['simple', 'vague-0'], [' page', 'pages'], [' site', null],
  ])
})
test('words that settle one point and not another show as confirmed', () => {
  const m = 'We open on 20 January.'
  expect(cut(m, p('finished_when', 0, 21, 'unclear'), p('deadline', 0, 21, 'confirmed'))).toEqual([['We open on 20 January', 'deadline'], ['.', null]])
})
test('no quotes, or a quote from the later reply, leaves the message whole', () => {
  expect(cut('hello')).toEqual([['hello', null]])
  expect(cut('hello', { ...p('pages', 0, 1, 'confirmed'), span: null })).toEqual([['hello', null]])
})
