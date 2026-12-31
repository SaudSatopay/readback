import type { Label } from '../lib/types'

export interface Scored { truth: 'stated' | 'unclear' | 'not_stated'; app: Label }

const share = (part: number, whole: number) => (whole ? part / whole : 0)

/**
 * The range the true rate probably lies in, at 95% (Wilson). It assumes that every point is independent.
 * Points from one message are related, so the honest range is somewhat wider.
 */
export function interval(part: number, whole: number): [number, number] {
  if (!whole) return [0, 1]
  const z = 1.96, p = part / whole, d = 1 + z * z / whole, mid = p + z * z / (2 * whole), half = z * Math.sqrt(p * (1 - p) / whole + z * z / (4 * whole * whole))
  return [Math.max(0, (mid - half) / d), Math.min(1, (mid + half) / d)]
}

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

/** How often the two labellers gave the same label, counting only rows both filled in. */
export function agreement(pairs: [string, string][]) {
  const both = pairs.filter(([a, b]) => a && b)
  return { pairs: both.length, same: both.filter(([a, b]) => a === b).length }
}

export interface HandLabel { no: string | number; decision: string; a: string; b: string }
export interface Run { no: string | number; mode: string; failed?: string[]; app: Record<string, Label>; rules: Record<string, Label> }

const TRUTH: Record<string, Scored['truth']> = { S: 'stated', U: 'unclear', N: 'not_stated' }

/** Puts each label beside what the app said, keeping only points where both labellers agree. */
export function join(labels: HandLabel[], runs: Run[]) {
  const byNumber = new Map(runs.map(r => [String(r.no), r]))
  const mine = labels.filter(l => byNumber.has(String(l.no)))
  const agreed = mine.filter(l => l.a in TRUTH && l.a === l.b)
  const rows = (which: 'app' | 'rules'): Scored[] =>
    agreed.map(l => ({ truth: TRUTH[l.a], app: byNumber.get(String(l.no))![which][l.decision] }))
  return {
    mine, agreed, app: rows('app'), rules: rows('rules'),
    leftOut: mine.length - agreed.length, blank: mine.filter(l => !l.a || !l.b).length,
  }
}

/** Reasons not to publish a run. An empty run would otherwise look like a perfect score. */
export function problems(joined: ReturnType<typeof join>, runs: Run[]): string[] {
  const out: string[] = []
  if (joined.blank) out.push(`${joined.blank} labels are still empty`)
  const unmatched = runs.filter(r => !joined.mine.some(l => String(l.no) === String(r.no)))
  if (unmatched.length) out.push(`no labels match request ${unmatched.map(r => r.no).join(', ')}`)
  if (!joined.agreed.length) out.push('there is nothing to score')
  const backup = runs.filter(r => r.mode !== 'ai').length
  if (backup) out.push(`${backup} requests ran in backup mode, so this doesn't measure the AI`)
  const broken = runs.filter(r => r.failed?.length).length
  if (broken) out.push(`${broken} requests had a failed AI step`)
  return out
}
