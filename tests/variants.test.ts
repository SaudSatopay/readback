import { expect, test, vi } from 'vitest'
import { DECISIONS } from '@/lib/decisions'
import type { ReaderId, Reading } from '@/lib/types'
import { interval } from '@/eval/score'
import { labelWith, quantile, VARIANTS } from '@/eval/variants'

const MESSAGE = 'We need a website with 4 pages. Customers must pay by UPI.'
const READERS: ReaderId[] = ['freelancer', 'studio', 'shop', 'budget', 'agency']
/** Only the first reader found the pages. All five found the payments. */
const readings: Reading[] = READERS.flatMap(reader => DECISIONS.map(d => ({
  reader, decision: d.id, answer: d.id === 'pages' ? '4' : d.id === 'payments' ? 'yes' : d.answers === 'number' ? '5' : d.answers[0],
  quote: d.id === 'pages' && reader === 'freelancer' ? 'a website with 4 pages' : d.id === 'payments' ? 'Customers must pay by UPI' : null,
})))
const [bare, one, three, five] = VARIANTS
const agree = vi.fn(async (items: { id: string }[]) => Object.fromEntries(items.map(i => [i.id, 'settles' as const])))

test('one reader’s quote is enough for one reader, not for three or five', async () => {
  for (const [v, pages] of [[one, 'confirmed'], [three, 'unclear'], [five, 'unclear']] as const)
    expect(await labelWith(v, readings, MESSAGE, agree)).toMatchObject({ pages, payments: 'confirmed' })
})
test('without the check, no check is made and a found quote is trusted', async () => {
  agree.mockClear()
  expect((await labelWith(bare, readings, MESSAGE, agree)).pages).toBe('confirmed')
  expect(agree).not.toHaveBeenCalled()
})
test('a failed check confirms nothing in any set-up that uses it', async () => {
  const fails = async (items: { id: string }[]) => Object.fromEntries(items.map(i => [i.id, 'failed' as const]))
  for (const v of [one, three, five]) expect(Object.values(await labelWith(v, readings, MESSAGE, fails))).not.toContain('confirmed')
})
test('the interval matches published values', () => {
  const pct = (a: number, b: number) => interval(a, b).map(x => Number((x * 100).toFixed(1)))
  expect(pct(1, 44)).toEqual([0.4, 11.8])
  expect(pct(0, 10)).toEqual([0, 27.8])
  expect(pct(5, 10)).toEqual([23.7, 76.3])
  expect(interval(0, 0)).toEqual([0, 1])
})
test('quantiles', () => {
  expect(quantile([3, 1, 2], 0.5)).toBe(2)
  expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5)
  expect(quantile([], 0.95)).toBe(0)
})
