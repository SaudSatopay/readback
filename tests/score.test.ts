import { describe, expect, test } from 'vitest'
import { agreement, score, type Scored } from '@/eval/score'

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
