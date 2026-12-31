'use client'
import type { View } from '@/lib/session'
import { STATE_WORD, Tent } from './Tent'

/** Every point as a small marker, with the count that matters. */
export function Strip({ view, active, onOpen }: { view: View; active: string | null; onOpen: (id: string) => void }) {
  return (
    <div className="strip">
      <ol>
        {view.rows.map(r => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(r.id)} aria-current={active === r.id || undefined} aria-label={`${r.number ?? '✓'} ${r.title}, ${STATE_WORD[r.state]}`}>
              <Tent state={r.state} number={r.number} big={active === r.id} />
            </button>
          </li>
        ))}
      </ol>
      <p>{view.settled} of {view.rows.length} points settled</p>
    </div>
  )
}
