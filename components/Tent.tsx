import type { RowState } from '@/lib/session'

export const STATE_WORD: Record<RowState, string> = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing', yours: 'Your answer' }

/** The numbered crime-scene marker. Settled points become a round tick. */
export function Tent({ state, number, big }: { state: RowState; number: number | null; big?: boolean }) {
  const done = state === 'confirmed' || state === 'yours'
  return <span aria-hidden className={`tent ${state}${big ? ' now' : ''}`}>{done ? '✓' : number}</span>
}
