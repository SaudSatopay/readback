import type { Run } from './score'

/**
 * What happened to one point: `right` and `asked` when the client had said it, `open` and `wrong` when they hadn't.
 * `split` when the two labellers disagreed, so nobody can say.
 */
export type Outcome = 'right' | 'open' | 'asked' | 'wrong' | 'split'
export interface Line { no: string; cells: { decision: string; outcome: Outcome }[]; requests: { stated: number; kept: number } | null }

/** Puts every published label beside every published answer. Nothing is left out, so the page can be checked against the files. */
export function cells(labels: string, runs: (Run & { requests?: { stated: number; kept: number } })[], set: string): Line[] {
  const rows = labels.trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(r => r[1] === set)
  return runs.map(run => ({
    no: String(run.no), requests: run.requests ?? null,
    cells: rows.filter(r => r[0] === String(run.no)).map(([, , decision, a, b]) => {
      const sure = run.app[decision] === 'confirmed'
      return { decision, outcome: a !== b ? 'split' : a === 'S' ? (sure ? 'right' : 'asked') : sure ? 'wrong' : 'open' }
    }),
  }))
}

export const tally = (lines: Line[]) => {
  const n: Record<Outcome, number> = { right: 0, open: 0, asked: 0, wrong: 0, split: 0 }
  for (const l of lines) for (const c of l.cells) n[c.outcome]++
  return n
}
