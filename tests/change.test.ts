/** The plain rules that can hold a client's answer back, one sentence at a time. */
import { describe, expect, test } from 'vitest'
import { money, theirWords, undecided } from '@/lib/change'
import { rulesOnly } from '@/lib/rules-only'
import { listMisfit, pageNames } from '@/lib/pages'
import { CASES } from '@/eval/cases'

describe('undecided: a sentence that leaves the quote open never settles it, whatever the AI says', () => {
  test.each([
    ['Maybe we could do 6 pages.', '6 pages'], ['We might increase it to 7 pages.', '7 pages'], ['Actually, maybe six.', 'six'], ['Can you make it 6 pages?', 'make it 6 pages'],
    ['Can you make it 6 pages, and launch in March?', 'make it 6 pages'], ['We are not sure about the logo.', 'the logo'], ['How about 6 pages?', '6 pages'],
  ])('%s', (sentence, quote) => expect(undecided(sentence, quote)).toBe(true))
  test.each([
    ['5 pages, we will send photos, logo is ready, when can you start?', '5 pages'], ['5 pages, we will send photos, logo is ready, when can you start?', 'logo is ready'], ['All text and photos will be provided by us.', 'All text and photos will be provided by us'],
    ['We will send the photos, let me know if you need anything else.', 'We will send the photos'], ['My wife and I want 6 pages instead of 4.', '6 pages instead of 4'], ['We’ll send photos, maybe a video too.', 'We’ll send photos'],
    ['Launch in May, no problem.', 'Launch in May'], ['Make it 4 pages and maybe add a blog later.', 'Make it 4 pages'],
    ['Will send the photos by Monday, ok?', 'Will send the photos by Monday'], ['Do not take payments on the site, understood?', 'Do not take payments on the site'],
  ])('not held back: %s', (sentence, quote) => expect(undecided(sentence, quote)).toBe(false))
})

describe('theirWords: the brief may only be reworded with words the client wrote', () => {
  const base = 'Exactly 3 pages: Home, Menu and Contact'
  test.each([
    ['30 April 2027', ['Launch by 15 March 2027', 'Change the deadline from 15 March 2027 to 30 April 2027.'], []], ['₹40,000, hosting included', ['Budget ₹40,000', 'with hosting included in the budget'], []],
    ['6 pages', ['4 pages', 'Six is right.'], []], ['4 pages: Home, Menu, Contact and About', [base, 'adding About'], ['4']], ['3 pages: Home, Gallery and Contact', [base, 'Replace the Menu page with a Gallery page'], ['3']],
  ])('%s', (text, sources, allowed) => expect(theirWords(text, sources, allowed)).toBe(text))
  test.each([['29 March 2027', ['15 March 2027', 'extend it by two weeks']], ['₹45,000', ['₹40,000', 'hosting is extra']], ['a professional modern site', ['a site', 'ok']], ['5 pages', ['4 pages', 'one more please']], ['', ['x']], ['call [phone••••]', ['call [phone••••]']]])(
    'not the client’s: %s', (text, sources) => expect(theirWords(text, sources)).toBeNull())
  test.each([['₹40,000 for 4 pages', [40000]], ['40k including hosting', [40000]], ['1.5 lakh', [150000]], ['$1,200.50', [1200.5]], ['pay in 2 parts', []], ['by 15 March 2027', []], ['Rs. 5000', [5000]]])('money in %s', (text, found) => expect(money(text)).toEqual(found))
})

describe('page lists', () => {
  test.each([
    ['Exactly 3 pages: Home, Menu and Contact', ['Home', 'Menu', 'Contact']], ['4 pages (Home, Classes, Prices & Contact)', ['Home', 'Classes', 'Prices', 'Contact']], ['five pages', []],
    ['Pages: Home; Books and gifts; Terms and conditions', ['Home', 'Books and gifts', 'Terms and conditions']], ['We need it quickly and cheaply, with a nice big picture of our lovely shop', []],
  ])('%s', (text, names) => expect(pageNames(text)).toEqual(names))
  test.each([['four pages: Home, Services, About', 3], ['2 pages: Home, Menu, Contact', 3], ['four pages (Home, Services, About)', 3], ['5 pages: Weddings, Portraits, Newborn, Contact', 4]])('misfit: %s', (t, named) => expect(listMisfit(t)?.names).toHaveLength(named))
  test.each([
    '5 pages: Home, About, Services, Contact, Terms and conditions', '6 pages: Home, About, Services, Contact, Terms and conditions', '4 pages for our shop', 'five pages. Home, Services',
    '5 pages (mobile friendly, SEO ready)', '10 pages: home, about, 6 service pages, blog, contact', '4 pages: Home, About, Products (with 3 categories), Contact', '4 pages: Home, About, Services, Contact form', '3 pages - clean, fast, simple design, easy to edit', '4 pages: Home, About, Services, Contact, nothing fancy',
  ])('can’t be called wrong: %s', t => expect(listMisfit(t)).toBeNull())
})
describe('backup mode never confirms a trap', () => {
  const sure = (id: string) => rulesOnly(CASES.find(c => c.id === id)!.message)
  test.each(['TC-002', 'TC-010', 'TC-012', 'TC-015', 'TC-017', 'TC-020', 'TC-024', 'AUDIT-A'])('%s', id => {
    expect(sure(id).points.filter(p => p.label === 'confirmed').map(p => p.quote)).toEqual([])
  })
  test('TC-003 confirms the exact count only', () => expect(sure('TC-003').points.filter(p => p.label === 'confirmed').map(p => p.id)).toEqual(['pages']))
  test('TC-016 is not a request', () => expect(sure('TC-016').scope).toBe('not_a_request'))
})
