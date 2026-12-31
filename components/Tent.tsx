import type { RowState } from '@/lib/session'

export const STATE_WORD: Record<RowState, string> = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing', yours: 'Your answer' }
const ON_SHEET = 16

/** The numbered evidence marker, photographed in 3D. Settled points get a hand-drawn tick instead. */
export function Tent({ state, number, big }: { state: RowState; number: number | null; big?: boolean }) {
  if (state === 'confirmed' || state === 'yours' || !number) {
    return (
      <svg aria-hidden viewBox="0 0 40 40" className={`tick ${state}`}>
        <path d="M7.500 21.500c3.200 2.700 5.600 6.300 7.600 10.700C19.400 21.200 25.200 12.600 34 6.500" pathLength="1" />
      </svg>
    )
  }
  const i = number - 1
  return (
    <span
      aria-hidden className={`tent ${state}${big ? ' now' : ''}${number > ON_SHEET ? ' plain' : ''}`}
      style={number > ON_SHEET ? undefined : { backgroundPosition: `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 3) * 100}%` }}
    >
      {number > ON_SHEET && number}
    </span>
  )
}
