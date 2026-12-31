/** The plain rules behind a client's answer, one sentence at a time. */
import { describe, expect, test } from 'vitest'
import { changeIn } from '@/lib/change'
import { dateIn } from '@/lib/context'
import { rulesOnly } from '@/lib/rules-only'
import { listMisfit, nextPages, pageNames, samePages } from '@/lib/pages'
import { CASES } from '@/eval/cases'

describe('changeIn', () => {
  test.each(['Make it 6 pages instead of 4.', 'Actually, we want 6 pages.', 'Replace the old deadline with 30 April 2027.', 'We no longer need a contact form.', 'Stay with four.', 'Correction: 6 pages.', 'We have decided on six.', 'Please extend it to May 5.'])('a change: %s', s => expect(changeIn(s)).toBe('replace'))
  test.each(['Maybe we could do 6 pages.', '6 pages if the budget allows.', 'The marketing team wants six.', 'Can you make it 6 pages?', 'Friday would be great, but Monday is also fine.', 'Whatever you recommend.', 'We are still deciding.', 'Yes, but only after launch.', 'The third one depends on cost.', 'Actually, maybe six.'])('only a maybe: %s', s => expect(changeIn(s)).toBe('maybe'))
  test.each(['We need 6 pages.', 'Yes.', 'Launch by 15 May 2027.', 'The site is live and a test enquiry reaches our inbox.', '3 rounds would be better.'])('a plain statement: %s', s => expect(changeIn(s)).toBeUndefined())
  test('a change announced one sentence earlier counts, but does not leak into another topic', () => {
    expect(changeIn('We need 6 pages.', 'Four no longer works.')).toBe('replace')
    expect(changeIn('We need online deposits.', 'Replace the old deadline with 30 April 2027.')).toBeUndefined()
  })
})
describe('page lists', () => {
  test.each([
    ['Exactly 3 pages: Home, Menu and Contact', ['Home', 'Menu', 'Contact']], ['4 pages (Home, Classes, Prices & Contact)', ['Home', 'Classes', 'Prices', 'Contact']], ['five pages', []],
    ['Pages: Home; Books and gifts; Terms and conditions', ['Home', 'Books and gifts', 'Terms and conditions']], ['We need it quickly and cheaply, with a nice big picture of our lovely shop', []],
  ])('%s', (text, names) => expect(pageNames(text)).toEqual(names))
  const base = ['Home', 'Menu', 'Contact']
  test.each([
    ['make it 4 pages, adding About', ['Home', 'Menu', 'Contact', 'About']], ['Replace Menu with About. Still 3 pages', ['Home', 'About', 'Contact']], ['Actually, remove Menu', ['Home', 'Contact']],
    ['add About and Gallery', ['Home', 'Menu', 'Contact', 'About', 'Gallery']], ['Make it 2 pages: Home and Shop', ['Home', 'Shop']], ['drop the Menu page and add a Blog page', ['Home', 'Contact', 'Blog']], ['make it 6 pages', null], ['remove the slider', null],
  ])('%s', (text, names) => expect(nextPages(base, text)).toEqual(names))
  test('something added in the next sentence is not a page', () => expect(nextPages(base, 'Make it 4 pages.', 'Make it 4 pages. Add a contact form.')).toBeNull())
  test('order and small words don’t matter', () => { expect(samePages(['Home', 'About us'], ['About', 'Homepage'])).toBe(true); expect(samePages(['Home', 'Menu'], ['Home', 'About'])).toBe(false) })
  test.each([['four pages: Home, Services, About', 3], ['2 pages: Home, Menu, Contact', 3]])('misfit: %s', (t, named) => expect(listMisfit(t)?.named).toBe(named))
  test.each(['5 pages: Home, About, Services, Contact, Terms and conditions', '6 pages: Home, About, Services, Contact, Terms and conditions', '4 pages for our shop', 'five pages. Home, Services'])('fits: %s', t => expect(listMisfit(t)).toBeNull())
})
test('dateIn finds the date, and nothing when there is none', () => {
  expect(['Replace the old deadline with 30 April 2027', 'move it to next Friday', 'in two weeks', 'push it back a bit'].map(dateIn)).toEqual(['30 April 2027', 'next Friday', 'two weeks', null])
})
describe('backup mode never confirms a trap', () => {
  const sure = (id: string) => rulesOnly(CASES.find(c => c.id === id)!.message)
  test.each(['TC-002', 'TC-010', 'TC-012', 'TC-015', 'TC-017', 'TC-020', 'TC-024', 'AUDIT-A'])('%s', id => {
    expect(sure(id).points.filter(p => p.label === 'confirmed').map(p => p.quote)).toEqual([])
  })
  test('TC-003 confirms the exact count only', () => expect(sure('TC-003').points.filter(p => p.label === 'confirmed').map(p => p.id)).toEqual(['pages']))
  test('TC-016 is not a request', () => expect(sure('TC-016').scope).toBe('not_a_request'))
})
