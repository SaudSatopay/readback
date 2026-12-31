'use client'
import type { Row } from '@/lib/session'

const Arrow = ({ back }: { back?: boolean }) => <svg viewBox="0 0 24 24" aria-hidden><path d={back ? 'M15 4 7 12l8 8' : 'm9 4 8 8-8 8'} /></svg>

/** Where the user is in the walk-through, with a way to go back. */
export function Steps({ rows, at, turn }: { rows: Row[]; at: string | null; turn: (id: string | null) => void }) {
  const marked = rows.filter(r => r.number !== null)
  const place = at === null ? marked.length : Math.max(0, marked.findIndex(r => r.id === at))
  return (
    <div className="steps">
      <button type="button" aria-label="Previous point" disabled={place === 0} onClick={() => turn(marked[place - 1].id)}><Arrow back /></button>
      <p>{at === null ? 'Done' : `${place + 1} of ${marked.length}`}</p>
      <button type="button" aria-label="Next point" disabled={at === null} onClick={() => turn(marked[place + 1]?.id ?? null)}><Arrow /></button>
    </div>
  )
}
