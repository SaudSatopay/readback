import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { rulesOnly } from '../lib/rules-only'
import { bakeryReview, MESSAGE } from './bakery'
import { expect, test } from './browser'

const lines = (...x: unknown[]) => x.map(l => JSON.stringify(l)).join('\n') + '\n'
async function mock(page: Page, review: unknown = bakeryReview(), wait = 0) {
  const calls: string[] = []
  await page.route('**/api/review', async route => {
    calls.push(route.request().postData()!)
    if (wait) await new Promise(r => setTimeout(r, wait))
    await route.fulfill({ contentType: 'application/x-ndjson', body: lines({ type: 'step', step: 'reading', done: 5, total: 5 }, { type: 'review', review }) }).catch(() => {})
  })
  return calls
}
async function open(page: Page, message = MESSAGE) {
  await page.goto('/')
  await page.getByLabel('Client’s message').fill(message)
  await page.getByRole('button', { name: 'Find what’s missing' }).click()
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
  await settled(page)
}
/** Waits until everything has landed, as a person would before clicking. */
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || Number(a.effect?.getComputedTiming().endTime) > 5000))
/** The second step: the reply. */
const toReply = (page: Page) => page.getByRole('button', { name: 'Your reply', exact: true }).click()
/** From the cards on a phone to the brief. The link goes to the reply first, because that is what people come for. */
const toBrief = async (page: Page) => { await page.getByRole('button', { name: 'Skip to reply' }).click(); await page.getByRole('button', { name: 'The brief', exact: true }).click() }
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

test.describe('on a computer', () => {
  test.beforeEach(({ context }) => context.grantPermissions(['clipboard-read', 'clipboard-write']))

  test('paste, review, open a marker, edit, tick, copy the brief and the reply', async ({ page }) => {
    await mock(page)
    await open(page)
    await expect(page.getByText('4 of 12 points settled')).toBeVisible()
    await expect(page.getByLabel('Client’s message')).toContainText('Crumb & Co')

    await page.getByRole('button', { name: /^Rounds of changes/ }).click()
    await page.getByText('How we decided').click()
    await expect(page.getByText('All five AI readers assumed 2 rounds.')).toBeVisible()
    await expect(page.getByText('20 of 20 real requests leave this out too.')).toBeVisible()

    await page.getByRole('textbox', { name: 'Rounds of changes' }).fill('Two rounds, agreed by phone')
    await expect(page.getByText('5 of 12 points settled')).toBeVisible()
    await page.locator('summary', { hasText: 'Checklist' }).click()
    await page.getByRole('checkbox', { name: /Contact form/ }).check()

    await page.getByText('Save the brief').click()
    await page.getByRole('button', { name: 'Copy brief' }).click()
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
    const brief = await clipboard(page)
    expect(brief).toContain('Rounds of changes: Two rounds, agreed by phone (added by us)')
    expect(brief).toContain('Pages: To be confirmed')
    expect(brief).toContain('[x] Contact form: “a contact form”')

    await page.getByRole('button', { name: 'See your reply' }).click()
    const reply = page.getByRole('textbox', { name: 'Your reply' })
    await expect(reply).toHaveValue(/You wrote “5–10 page”\. How many pages exactly/)
    await expect(reply).not.toHaveValue(/rounds of changes/)
    await reply.fill('Hi Meera, one question: how many pages?')
    await page.getByRole('button', { name: 'Copy reply' }).click()
    await expect.poll(() => clipboard(page)).toBe('Hi Meera, one question: how many pages?')
  })

  test('typing key by key keeps every space, in the brief, the checklist and the reply', async ({ page }) => {
    await mock(page)
    await open(page)
    const rounds = page.getByRole('textbox', { name: 'Rounds of changes' })
    await rounds.pressSequentially('Two rounds, by phone')
    await expect(rounds).toHaveValue('Two rounds, by phone')
    await page.locator('summary', { hasText: 'Checklist' }).click()
    const task = page.locator('.checklist, details').getByRole('textbox').first()
    await task.fill('')
    await task.pressSequentially('A new form')
    await expect(task).toHaveValue('A new form')
    await toReply(page)
    const reply = page.getByRole('textbox', { name: 'Your reply' })
    await reply.fill('')
    await reply.pressSequentially('Hi Meera, one thing')
    await expect(reply).toHaveValue('Hi Meera, one thing')
  })

  test('two fast clicks send one request, and edits survive a refresh', async ({ page }) => {
    const calls = await mock(page, bakeryReview(), 400)
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).dblclick()
    await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
    expect(calls).toHaveLength(1)
    await page.getByRole('textbox', { name: 'Payments' }).fill('No payments')
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Payments' })).toHaveValue('No payments')
    expect(calls).toHaveLength(1)
  })

  test('contact details never leave the browser, and still show on screen', async ({ page }) => {
    const calls = await mock(page, { mode: 'ai', scope: 'website', readers: 5, points: [] })
    await open(page, 'We need a site for our shop. Call Asha on 98765 43210.')
    expect(calls[0]).not.toContain('98765')
    await expect(page.getByLabel('Client’s message')).toContainText('98765 43210')
  })

  test('changing the reply style never throws away the user’s own words without asking', async ({ page }) => {
    await mock(page)
    await open(page)
    await toReply(page)
    const reply = page.getByRole('textbox', { name: 'Your reply' })
    await page.getByRole('radio', { name: 'Formal' }).check({ force: true })
    await expect(reply).toHaveValue(/^Hello,/)
    await reply.fill('My words')
    await page.getByRole('radio', { name: 'Short' }).click({ force: true })
    await expect(reply).toHaveValue('My words')
    await page.getByRole('button', { name: 'Replace my text' }).click()
    await expect(reply).toHaveValue(/^Hi, a few questions/)
  })

  test('the client’s answer clears markers, and a failure changes nothing', async ({ page }) => {
    await mock(page)
    await open(page)
    await page.route('**/api/reply', r => r.fulfill({ status: 502, json: { error: 'ai_failed' } }))
    await toReply(page)
    await page.getByRole('button', { name: 'Paste their answer' }).click()
    await page.getByLabel('Client’s answer').fill('6 pages please')
    await page.getByRole('button', { name: 'Update the brief' }).click()
    await expect(page.getByText('We couldn’t read that answer')).toBeVisible()
    await expect(page.getByText('4 of 12 points settled')).toBeVisible()
    await page.unroute('**/api/reply')
    await page.route('**/api/reply', r => r.fulfill({ json: { points: [{
      id: 'pages', kind: 'decision', title: 'Pages', label: 'confirmed', category: 'deliverable', quote: '6 pages', span: { start: 0, end: 7 }, answers: [], question: null, from: 'reply', value: '6',
      trace: { quoted: 1, total: 1, verdict: 'settles', rule: 'The client’s reply answers this, and the check agreed' } }] } }))
    await page.getByRole('button', { name: 'Update the brief' }).click()
    await expect(page.getByText('5 of 12 points settled')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/^Hi, thanks for the answers/)
    await page.getByRole('button', { name: 'The brief', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Pages', exact: true })).toHaveValue('6 pages')
  })

  test('trying the AI again keeps the user’s edits, whether it works or not', async ({ page }) => {
    await page.route('**/api/review', r => r.fulfill({ status: 500, body: 'x' }))
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await page.getByRole('button', { name: 'Use backup mode' }).click()
    await page.getByRole('textbox', { name: 'Payments' }).fill('No payments')
    await page.getByRole('button', { name: 'Try the AI again' }).click()
    await expect(page.getByText('The AI still didn’t answer.')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Payments' })).toHaveValue('No payments')
    await page.unroute('**/api/review')
    await mock(page)
    await page.getByRole('button', { name: 'Try the AI again' }).click()
    await expect(page.getByText('This is backup mode')).toBeHidden()
    await expect(page.getByRole('textbox', { name: 'Payments' })).toHaveValue('No payments')
  })

  test('guess first: the user’s guesses are scored against the client’s words', async ({ page }) => {
    await mock(page, bakeryReview(), 6000)
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await page.getByRole('button', { name: 'Make your own guess while you wait' }).click()
    await page.getByRole('button', { name: '5 pages' }).click()
    await page.getByRole('button', { name: 'Open the brief' }).click()
    await expect(page.getByText('You guessed 1 point. The client had settled 0 of them.')).toBeVisible()
  })

  test('“New message” by mistake loses nothing', async ({ page }) => {
    await mock(page)
    await open(page)
    await page.getByRole('textbox', { name: 'Rounds of changes' }).fill('Two rounds')
    await page.getByRole('button', { name: 'New message' }).click()
    await expect(page.getByRole('heading', { name: 'Nobody said it.' })).toBeVisible()
    await expect(page.getByLabel('Client’s message')).toHaveValue('')
    await page.reload()
    await page.getByRole('button', { name: 'Go back to your last brief' }).click()
    await expect(page.getByRole('textbox', { name: 'Rounds of changes' })).toHaveValue('Two rounds')
    await expect(page.getByLabel('Client’s message')).toContainText('Crumb & Co')
  })

  test('when copying is blocked, the text is selected for copying by hand', async ({ page }) => {
    await mock(page)
    await page.addInitScript(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')) })
    await open(page)
    await page.getByText('Save the brief').click()
    await page.getByRole('button', { name: 'Copy brief' }).click()
    await expect(page.getByText('Your browser blocked copying')).toBeVisible()
    expect(await page.evaluate(() => { const t = document.activeElement as HTMLTextAreaElement; return t.value.slice(t.selectionStart, t.selectionEnd) })).toContain('PROJECT BRIEF')
  })
})

test.describe('when something goes wrong', () => {
  const send = async (page: Page, message: string) => {
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(message)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
  }
  test('text typed before the page is ready is never replaced by an older draft', async ({ page }) => {
    await send(page, 'an old draft')
    await expect(page.locator('.notice')).toContainText('at least 20')
    await page.route('**/*.js', async r => { await new Promise(x => setTimeout(x, 700)); await r.continue() })
    await page.goto('/', { waitUntil: 'commit' })
    await page.getByLabel('Client’s message').fill('A newer message about a website')
    await page.waitForTimeout(1500)
    await expect(page.getByLabel('Client’s message')).toHaveValue('A newer message about a website')
  })
  test('text typed just after the older draft was read is not drawn over', async ({ page }) => {
    await send(page, 'a website')
    await expect(page.locator('.notice')).toContainText('at least 20 characters')
    // On a slow computer the box already takes text here, but nothing on the page listens to it yet.
    await page.addInitScript(() => {
      const read = Storage.prototype.getItem
      Storage.prototype.getItem = function (key) {
        queueMicrotask(() => {
          const box = document.querySelector<HTMLTextAreaElement>('#message')
          if (!box || box.dataset.typed) return
          box.dataset.typed = 'yes'
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'A newer message about a website')
          box.dispatchEvent(new Event('input', { bubbles: true }))
        })
        return read.call(this, key)
      }
    })
    await page.goto('/')
    await expect(page.locator('#message[data-typed]')).toHaveValue('A newer message about a website')
    await page.waitForTimeout(500)
    await expect(page.getByLabel('Client’s message')).toHaveValue('A newer message about a website')
  })
  test('too short and too long say what to do, and keep the text', async ({ page }) => {
    await send(page, 'a website')
    await expect(page.locator('.notice')).toContainText('at least 20 characters')
    await expect(page.getByLabel('Client’s message')).toHaveValue('a website')
    await send(page, 'a '.repeat(3100))
    await expect(page.locator('.notice')).toContainText('6,000')
  })
  for (const [name, status, text] of [['rate limited', 429, 'ten minutes'], ['server down', 500, 'didn’t answer']] as const)
    test(`${name}: explains, and offers backup mode`, async ({ page }) => {
      await page.route('**/api/review', r => r.fulfill({ status, body: 'x' }))
      await send(page, MESSAGE)
      await expect(page.locator('.notice')).toContainText(text)
      await page.getByRole('button', { name: 'Use backup mode' }).click()
      await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
      await expect(page.getByText('This is backup mode')).toBeVisible()
      await expect(page.getByRole('textbox', { name: 'Pages', exact: true })).toHaveValue('')
    })
  test('offline: explains, and backup mode works with no connection', async ({ page }) => {
    await page.route('**/api/review', r => r.abort())
    await send(page, MESSAGE)
    await expect(page.locator('.notice')).toContainText('connection')
    await page.getByRole('button', { name: 'Use backup mode' }).click()
    await expect(page.getByText('This is backup mode')).toBeVisible()
  })
  test('a recipe is not a request', async ({ page }) => {
    await mock(page, { mode: 'ai', scope: 'not_a_request', readers: 5, points: [] })
    await send(page, 'Mix two cups of flour with water and salt.')
    await expect(page.locator('.notice')).toContainText('doesn’t ask for any work')
  })
  test('the real server without a key answers in backup mode', async ({ page }) => {
    await send(page, 'Build a modern website quickly')
    await expect(page.getByText('This is backup mode')).toBeVisible({ timeout: 15_000 })
    await toReply(page)
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/“quickly”[\s\S]*“modern”/)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 664 }, hasTouch: true, isMobile: true })
  test('in backup mode the main button is still on the first screen', async ({ page }) => {
    await page.route('**/api/review', r => r.fulfill({ status: 500, body: 'x' }))
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await page.getByRole('button', { name: 'Use backup mode' }).click()
    await expect(page.getByText('This is backup mode')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ask this' })).toBeInViewport({ ratio: 1 })
  })
  test('the bar stays put while the cards change, and the dark side never flickers', async ({ page }) => {
    await mock(page)
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await expect(page.getByRole('heading', { name: '“5–10 page” is a range.' })).toBeVisible()
    await settled(page)
    await page.getByRole('button', { name: 'Ask this' }).click()
    const layers = await page.waitForFunction(() => { const l = document.getAnimations().map(a => (a.effect as KeyframeEffect)?.pseudoElement ?? '').filter(p => p.startsWith('::view-transition-')); return l.length ? l.join() : null })
    expect(await layers.jsonValue()).not.toMatch(/old\(top-bar\)|new\(top-bar\)/)
    // The dark side has its own layer, and no animation, so it can't flicker.
    expect(await page.locator('.walk-shade').evaluate(e => getComputedStyle(e).viewTransitionName)).toBe('shade')
    expect(await layers.jsonValue()).not.toMatch(/new\(shade\)/)
    await settled(page)
    await expect(page.getByText('2 of 8')).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Previous point' }).click()
    await expect(page.getByRole('heading', { name: '“5–10 page” is a range.' })).toBeVisible()
  })
  test('one point at a time, then the brief and reply', async ({ page }) => {
    await mock(page)
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await expect(page.getByRole('heading', { name: '“5–10 page” is a range.' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ask this' })).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.bubble mark')).toBeInViewport()
    await page.getByRole('button', { name: 'I know the answer' }).click()
    await page.getByLabel('Your answer').fill('6 pages')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.getByRole('button', { name: 'Ask this' }).click()
    await toBrief(page)
    await expect(page.getByRole('textbox', { name: 'Pages', exact: true })).toHaveValue('6 pages')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})

for (const [name, width] of [['computer', 1440], ['tablet', 820], ['phone', 375]] as const)
  test(`no serious accessibility problems and no sideways scrolling: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await mock(page)
    const check = async () => {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
    await page.goto('/')
    await check()
    await page.getByLabel('Client’s message').fill(MESSAGE)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await expect(page.getByText(name === 'phone' ? '1 of 8' : 'of 12 points settled')).toBeVisible()
    await settled(page)
    await check()
    if (name === 'phone') await toBrief(page)
    else await page.getByRole('button', { name: 'One at a time' }).click()
    await settled(page)
    await check()
    if (name !== 'phone') await page.getByRole('button', { name: 'See the brief' }).click()
    await toReply(page)
    await settled(page)
    await check()
    await page.goto('/eval')
    await check()
  })

test('the whole journey works by keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await mock(page)
  await page.goto('/')
  await page.getByLabel('Client’s message').focus()
  await page.keyboard.insertText(MESSAGE)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
  const reach = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    for (let i = 0; i < 80 && !(await button.evaluate(e => e === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await reach('Your reply')
  await reach('Copy reply')
  await expect.poll(() => clipboard(page)).toContain('before the quote')
})

test('every card of the walk-through has its own picture, and dawn waits until nothing is left to ask', async ({ page }) => {
  const missing: string[] = []
  page.on('response', r => { if (r.status() >= 400 && r.url().includes('/film/') && !r.url().endsWith('.mp4')) missing.push(r.url()) })
  await page.route('**/api/review', r => r.fulfill({ status: 500, body: 'x' }))
  await page.goto('/')
  await page.getByLabel('Client’s message').fill('Build a modern website quickly')
  await page.getByRole('button', { name: 'Find what’s missing' }).click()
  await page.getByRole('button', { name: 'Use backup mode' }).click()
  await page.getByRole('button', { name: 'One at a time' }).click()
  const picture = () => page.locator('.walk-film').evaluate(e => getComputedStyle(e).backgroundImage.match(/film\/([^"]+)/)?.[1])
  for (const name of ['w1.webp', 'w2.webp', ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => `y${n}.webp`)]) {
    await expect.poll(picture).toBe(name)
    await settled(page)
    await page.locator('.walk-actions .big').click()
  }
  await expect(page.getByRole('heading', { name: 'Now ask them.' })).toBeVisible()
  expect(await picture()).toBe('start.jpg')
  await page.waitForLoadState('networkidle')
  expect(missing).toEqual([])
})

test('the film starts by itself, then loops, and never blocks the paste box', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Client’s message').fill('A site for our shop, please')
  await expect(page.locator('video[src*=drop]')).toHaveClass('on', { timeout: 10_000 })
  await expect(page.locator('video[src*=loop]')).toHaveClass('on', { timeout: 10_000 })
  await expect(page.locator('video')).toHaveCount(1)
  const at = () => page.locator('video').evaluate((v: HTMLVideoElement) => (v.paused ? -1 : v.currentTime))
  const first = await at()
  await page.waitForTimeout(400)
  expect(await at()).not.toBe(first)
  await expect(page.getByLabel('Client’s message')).toHaveValue('A site for our shop, please')
})

test('screens change with one camera move, and the brief never flashes before it lands', async ({ page }) => {
  await mock(page, bakeryReview(), 300)
  await page.addInitScript(() => {
    const log: string[] = []
    Object.assign(window, { moves: log })
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (o => { const t = start(o); log.push([...(typeof o === 'object' && o?.types ? o.types : [])].join()); return t }) as typeof document.startViewTransition
    new MutationObserver(() => { const c = document.querySelector('.desk'); if (c && !log.includes('landing') && !log.includes('flash')) log.push(c.classList.contains('landing') ? 'landing' : 'flash') }).observe(document, { childList: true, subtree: true })
  })
  await open(page)
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'One at a time' }).click()
  await page.getByRole('button', { name: 'Ask this' }).click()
  await expect(page.getByRole('heading', { name: '“easy to update” could mean anything.' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
  await expect(page.getByText('They wrote “easy to update”.')).toBeVisible()
  await page.waitForTimeout(900)
  await page.getByRole('link', { name: 'How accurate is it?' }).click()
  await expect(page.getByRole('heading', { name: 'How accurate is it?' })).toBeVisible()
  await page.waitForTimeout(900)
  expect(await page.evaluate(() => (window as unknown as { moves: string[] }).moves)).toEqual(['read', 'open', 'landing', 'closer', 'next', 'away', 'proof'])
  await page.getByRole('link', { name: 'Readback' }).click()
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible()
})

test('visitors who ask for less motion get the still picture, not the film', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.waitForTimeout(800)
  await expect(page.locator('video')).toHaveCount(0)
  await expect(page.locator('.start-film img')).toHaveAttribute('src', /start/)
})

test('the proof page shows a result or says it is not measured', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'How accurate is it?' }).click()
  await expect(page.getByRole('heading', { name: 'How accurate is it?' })).toBeVisible()
  const cells = await page.locator('td').allTextContents()
  expect(cells.every(c => c.trim())).toBe(true)
  expect(cells.join()).not.toMatch(/null|NaN|undefined/)

  await page.getByRole('link', { name: 'See every label, request by request' }).click()
  await expect(page.getByRole('heading', { name: 'Every label.' })).toBeVisible()
  const grid = page.getByRole('region', { name: 'Every label of the fourth test' })
  await expect(grid.locator('tbody tr')).toHaveCount(25)
  await expect(grid.locator('td.wrong')).toHaveCount(0)
  await expect(grid.locator('td.asked')).toHaveCount(8)
})

/** What the server would return for "make it 6 pages" and friends. */
const heard = (id: string, title: string, quote: string, value: string, more = {}) => ({
  id, kind: 'decision', title, label: 'confirmed', category: 'deliverable', quote, span: { start: 0, end: quote.length }, answers: [], question: null, from: 'reply', value, said: quote,
  trace: { quoted: 1, total: 1, verdict: 'settles', rule: 'The client’s reply answers this, and the check agreed' }, ...more,
})
const answer = async (page: Page, text: string, points: object[], unused: object[] = []) => {
  await page.unroute('**/api/reply').catch(() => {})
  await page.route('**/api/reply', r => r.fulfill({ json: { points, unused } }))
  await toReply(page)
  if (!(await page.getByLabel('Client’s answer').isVisible())) await page.getByRole('button', { name: 'Paste their answer' }).click()
  await page.getByLabel('Client’s answer').fill(text)
  await page.getByRole('button', { name: 'Update the brief' }).click()
}

test.describe('when the client changes their mind', () => {
  test.beforeEach(({ context }) => context.grantPermissions(['clipboard-read', 'clipboard-write']))

  test('a clear change updates every copy of the brief, keeps the old answer, and can be undone', async ({ page }) => {
    await mock(page)
    await open(page)
    const text = 'Replace the old deadline with 30 April 2027.'
    await answer(page, text, [heard('deadline', 'Deadline', text, '120', { category: 'date', does: 'replaces', text: '30 April 2027' })])
    await expect(page.getByText('1 point is updated, so check if your price changes.')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/^Hi, thanks for the answers\. Noted the changes: deadline\. A few more questions:/)
    await page.getByRole('button', { name: 'Copy reply' }).click()
    await expect.poll(() => clipboard(page)).toContain('Noted the changes: deadline')
    expect(await clipboard(page)).not.toMatch(/Which one is right|exact quote|is that right/i)

    await page.getByRole('button', { name: 'The brief', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Deadline' })).toHaveValue('30 April 2027')
    await page.getByRole('button', { name: /^Deadline/ }).click()
    const past = page.getByLabel('Earlier answers')
    await expect(past).toContainText('We open on 20 January, so it should be live by then')
    await expect(past).toContainText('30 April 2027')
    await page.getByText('Save the brief').click()
    await page.getByRole('button', { name: 'Copy brief' }).click()
    await expect.poll(() => clipboard(page)).toContain('Deadline: 30 April 2027')
    expect(await clipboard(page)).not.toContain('20 January')

    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Deadline' })).toHaveValue('30 April 2027')
    await page.getByRole('button', { name: /^Deadline/ }).click()
    await page.getByRole('button', { name: /^Go back to/ }).click()
    await expect(page.getByRole('textbox', { name: 'Deadline' })).toHaveValue('We open on 20 January, so it should be live by then')
    await expect(page.getByLabel('Earlier answers')).toContainText('You put the older answer back')
  })

  test('sentences that changed nothing are listed, so nothing is dropped without a word', async ({ page }) => {
    await mock(page)
    await open(page)
    const text = 'Thanks for the quick reply! Payments: no thanks.'
    await answer(page, text, [heard('payments', 'Payments', 'Payments: no thanks', 'no', { category: 'feature', does: 'answers' })], [{ start: 0, end: 27 }])
    await expect(page.getByText('1 point is now settled.')).toBeVisible()
    await page.getByText('One part changed nothing').click()
    await expect(page.getByText('“Thanks for the quick reply!”')).toBeVisible()
  })

  test('a real contradiction is asked about, and what the user typed elsewhere stays', async ({ page }) => {
    await mock(page)
    await open(page)
    await page.getByRole('textbox', { name: 'Payments' }).fill('No payments')
    await answer(page, 'We need it by 5 May 2027.', [heard('deadline', 'Deadline', 'We need it by 5 May 2027', '125', { category: 'date' })])
    await expect(page.getByText('1 point changed and needs another look.')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/First you wrote “We open on 20 January, so it should be live by then”, then “We need it by 5 May 2027”\. Which one is right\?/)
    await page.getByRole('button', { name: 'The brief', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Payments' })).toHaveValue('No payments')
  })

  for (const width of [320, 375, 390, 768, 1024, 1440])
    test(`the history fits and stays accessible at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 860 })
      await mock(page)
      await page.goto('/')
      await page.getByLabel('Client’s message').fill(MESSAGE)
      await page.getByRole('button', { name: 'Find what’s missing' }).click()
      await expect(page.getByRole('button', { name: /Skip to reply|One at a time/ })).toBeVisible()
      await settled(page)
      if (width < 768) await toBrief(page)
      const long = `Replace the old deadline with 30 April 2027 ${'because of the festival season '.repeat(4)}`.trim()
      await answer(page, long, [heard('deadline', 'Deadline', long, '120', { category: 'date', does: 'replaces', text: '30 April 2027' })])
      await expect(page.getByText('1 point is updated')).toBeVisible()
      await page.getByRole('button', { name: 'The brief', exact: true }).click()
      await page.getByRole('button', { name: /^Deadline/ }).click()
      await expect(page.getByLabel('Earlier answers')).toBeVisible()
      await settled(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([])
    })
})

test.describe('what the client asks for, and asks you', () => {
  const ASKED = `${MESSAGE}\nCan you do it under 15k? Could you maybe also do Instagram posts?`
  const point = (id: string, title: string, quote: string, more: object) => ({
    id, kind: 'stated', title, label: 'unclear', category: null, quote, span: { start: ASKED.indexOf(quote), end: ASKED.indexOf(quote) + quote.length }, answers: [], question: null,
    trace: { quoted: 1, total: 1, verdict: 'partly', rule: 'The client asks you this, so only you can settle it' }, ...more,
  })
  const review = () => { const r = bakeryReview(); return { ...r, points: [...r.points, point('wish-0', 'Instagram posts', 'Could you maybe also do Instagram posts?', { question: 'You wrote “Could you maybe also do Instagram posts?” Should this be included?' }), point('asked-0', 'Can you do it under 15k?', 'Can you do it under 15k?', { asks: true })] } }
  test.beforeEach(({ context }) => context.grantPermissions(['clipboard-read', 'clipboard-write']))

  test('their question waits for my answer, and then the reply carries it', async ({ page }) => {
    await mock(page, review())
    await open(page, ASKED)
    await expect(page.getByRole('button', { name: /^Can you do it under 15k\? Your turn/ })).toBeVisible()
    await page.getByRole('button', { name: 'Your reply', exact: true }).click()
    await expect(page.getByText('They asked you:')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/Could you maybe also do Instagram posts\?” Should this be included\?/)
    await expect(page.getByRole('textbox', { name: 'Your reply' })).not.toHaveValue(/15k/)
    await page.getByRole('button', { name: 'The brief', exact: true }).click()
    await page.getByRole('textbox', { name: 'Can you do it under 15k?' }).fill('Yes, for up to 6 pages.')
    await page.getByRole('button', { name: 'See your reply' }).click()
    await expect(page.getByText('They asked you:')).toBeHidden()
    await page.getByRole('button', { name: 'Copy reply' }).click()
    await expect.poll(() => clipboard(page)).toContain('You asked “Can you do it under 15k?” Yes, for up to 6 pages.')
  })
  test('on a phone I can skip to the reply, and answer their question on its own card', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await mock(page, review())
    await page.goto('/')
    await page.getByLabel('Client’s message').fill(ASKED)
    await page.getByRole('button', { name: 'Find what’s missing' }).click()
    await expect(page.getByRole('button', { name: 'Skip to reply' })).toBeInViewport({ ratio: 1 })
    await settled(page)
    const counter = page.locator('.steps p')
    for (let i = 0; i < 12 && !(await page.getByRole('heading', { name: 'They asked you.' }).isVisible()); i++) {
      const before = await counter.innerText()
      await page.locator('.walk-actions .big').click()
      // On a busy computer the next card takes a moment to arrive.
      await expect(counter).not.toHaveText(before)
      await settled(page)
    }
    await page.getByRole('button', { name: 'Answer it' }).click()
    await page.getByLabel('Your answer').fill('Yes')
    await page.getByRole('button', { name: 'Save' }).click()
    await settled(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Skip to reply' }).click()
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/You asked “Can you do it under 15k\?” Yes/)
    await settled(page)
    // While the screen slides in, the page is a few pixels wider for one frame. A slow computer can measure just then.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
  test('two answers in one message become one question that quotes both', async ({ page }) => {
    const text = 'We need a site for our clinic with 5 pages. Our budget is 15k. Just 3 pages please. Total budget is 20k max.'
    await mock(page, { ...rulesOnly(text), mode: 'ai', readers: 5 })
    await open(page, text)
    await expect(page.getByRole('link', { name: /Our budget is 15k|Total budget is 20k max/ })).toHaveCount(2)
    await page.getByRole('button', { name: /^Budget/ }).click()
    await expect(page.getByText('They wrote “Our budget is 15k” and also “Total budget is 20k max”.')).toBeVisible()
    await toReply(page)
    await expect(page.getByRole('textbox', { name: 'Your reply' })).toHaveValue(/You wrote “5 pages” and also “3 pages”\. Which one is right\?[\s\S]*You wrote “Our budget is 15k” and also “Total budget is 20k max”\. Which one is right\?/)
    await expect(page.getByRole('group', { name: 'Also ask about' }).getByRole('button')).toHaveText(['Domain and hosting'])
  })
  test('budget and hosting are asked only after a click, and a refresh keeps them', async ({ page }) => {
    const text = 'We need a clean website for our gym with 4 pages.', reply = page.getByRole('textbox', { name: 'Your reply' }), budget = page.getByRole('button', { name: 'Budget', exact: true })
    await mock(page, { ...rulesOnly(text), mode: 'ai', readers: 5 })
    await open(page, text)
    await toReply(page)
    await expect(reply).not.toHaveValue(/budget/)
    await budget.click()
    await expect(reply).toHaveValue(/What budget do you have in mind\?/)
    await page.reload()
    await toReply(page)
    await expect(budget).toHaveAttribute('aria-pressed', 'true')
    await expect(reply).toHaveValue(/What budget do you have in mind\?/)
    await budget.click()
    await expect(reply).not.toHaveValue(/budget/)
  })
  test('a job that is no website gets no website questions, and says so', async ({ page }) => {
    const r = bakeryReview()
    await mock(page, { ...r, scope: 'other', points: r.points.filter(p => !['pages', 'payments', 'text_by', 'self_edit', 'enquiry_form'].includes(p.id)) })
    await open(page)
    await expect(page.getByText('We left out the questions that only fit a website.')).toBeVisible()
    await toReply(page)
    await expect(page.getByRole('textbox', { name: 'Your reply' })).not.toHaveValue(/pay on the site|contact form|edit the site/)
  })
})
