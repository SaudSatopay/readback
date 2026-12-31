import type { Label } from '../lib/types'

export interface Scored { truth: 'stated' | 'unclear' | 'not_stated'; app: Label }

const share = (part: number, whole: number) => (whole ? part / whole : 0)

/** Three numbers. The third stops an app that asks about everything from looking perfect. */
export function score(rows: Scored[]) {
  const confirmed = rows.filter(r => r.app === 'confirmed')
  const wrong = confirmed.filter(r => r.truth !== 'stated').length
  const gaps = rows.filter(r => r.truth !== 'stated')
  const stated = rows.filter(r => r.truth === 'stated')
  return {
    falseConfirmed: share(wrong, confirmed.length),
    gapsMissed: share(wrong, gaps.length),
    overAsked: share(stated.filter(r => r.app !== 'confirmed').length, stated.length),
  }
}

/** How often two people gave the same label, counting only rows both filled in. */
export function agreement(pairs: [string, string][]) {
  const both = pairs.filter(([a, b]) => a && b)
  return { pairs: both.length, same: both.filter(([a, b]) => a === b).length }
}
