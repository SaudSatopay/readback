import { describe, expect, test } from 'vitest'
import { agreement, join, problems, score, type Scored, bothFound, kept } from '@/eval/score'

const rows = (n: number, truth: Scored['truth'], app: Scored['app']): Scored[] => Array.from({ length: n }, () => ({ truth, app }))

describe('score', () => {
  test('hand-worked example', () => {
    // 20 confirmed labels, 1 of them wrong. 41 points the client did not settle, 1 of them missed. 25 stated points, 6 of them asked about.
    const got = score([
      ...rows(19, 'stated', 'confirmed'), ...rows(1, 'unclear', 'confirmed'),
      ...rows(15, 'unclear', 'unclear'), ...rows(20, 'not_stated', 'open'), ...rows(5, 'not_stated', 'assumed'),
      ...rows(4, 'stated', 'unclear'), ...rows(2, 'stated', 'open'),
    ])
    expect(got.falseConfirmed).toBeCloseTo(1 / 20)
    expect(got.gapsMissed).toBeCloseTo(1 / 41)
    expect(got.overAsked).toBeCloseTo(6 / 25)
  })
  test('no confirmed labels gives 0, never NaN', () => {
    expect(score(rows(3, 'not_stated', 'open'))).toEqual({ falseConfirmed: 0, gapsMissed: 0, overAsked: 0 })
    expect(score([])).toEqual({ falseConfirmed: 0, gapsMissed: 0, overAsked: 0 })
  })
})

test('agreement counts matching pairs, and ignores rows only one person filled in', () => {
  expect(agreement([['S', 'S'], ['S', 'U'], ['N', 'N'], ['N', '']])).toEqual({ pairs: 3, same: 2 })
})

describe('publishable', () => {
  const label = (no: string | number, a: string, b: string, decision = 'pages') => ({ no, decision, a, b })
  const run = (no: string | number, app: Scored['app'], mode = 'ai') => ({ no, mode, app: { pages: app }, rules: { pages: 'open' as const } })

  test('matches request numbers written as text or as numbers, and scores only where people agree', () => {
    const got = join([label('1', 'S', 'S'), label('2', 'S', 'U'), label('3', 'N', 'N')], [run(1, 'confirmed'), run(2, 'open'), run(3, 'confirmed')])
    expect(got.agreed).toHaveLength(2)
    expect([got.leftOut, got.blank]).toEqual([1, 0])
    expect(got.app).toEqual([{ truth: 'stated', app: 'confirmed' }, { truth: 'not_stated', app: 'confirmed' }])
    expect(problems(got, [run(1, 'confirmed'), run(2, 'open'), run(3, 'confirmed')])).toEqual([])
  })
  test('refuses to publish when labels are missing, nothing matched, or the AI fell back', () => {
    expect(problems(join([label('1', 'S', '')], [run('1', 'open')]), [run('1', 'open')]).join()).toMatch(/1 labels? .*empty/)
    expect(problems(join([label('9', 'S', 'S')], [run('1', 'open')]), [run('1', 'open')]).join()).toMatch(/no labels match request 1/i)
    expect(problems(join([label('1', 'S', 'S')], [run('1', 'open', 'rules')]), [run('1', 'open', 'rules')]).join()).toMatch(/backup mode/)
  })
})

describe('stated requests that reach the brief', () => {
  const brief = ['Online appointment booking online appointment booking', 'Budget Budget is 35k max', 'Contact form with a contact form']
  test.each([['online appointment booking', true], ['a booking page', true], ['a WhatsApp button', false], ['Budget is 35k', true], ['the website', false]] as const)('%s: %s', (request, there) => expect(kept(request, brief)).toBe(there))
  test('counts only what both labellers found', () => expect(bothFound(['a booking page', 'a chat button', 'in Hindi'], ['booking page for guests', 'the chat button'])).toEqual(['a booking page', 'a chat button']))
})
