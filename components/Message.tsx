'use client'
import type { MouseEvent } from 'react'
import { segments } from '@/lib/segments'
import type { Session } from '@/lib/session'
import type { Point } from '@/lib/types'

/** Which row of the brief a highlighted phrase belongs to. */
export const rowOf = (p: Point) => (p.kind !== 'vague' ? p.id : p.category === 'date' ? 'deadline' : 'look')

export function Message({ session, onOpen, active }: { session: Session; onOpen: (row: string) => void; active?: string | null }) {
  const open = (e: MouseEvent, id: string) => { e.preventDefault(); onOpen(id) }
  return (
    <div className="message" role="group" aria-label="Client’s message">
      {segments(session.message, session.review.points).map(({ text, start, point }) => {
        if (!point) return text
        const id = rowOf(point)
        return (
          <a key={start} href={`#row-${id}`} onClick={e => open(e, id)} className={`quote ${point.label === 'confirmed' ? 'said' : 'doubt'}${active === id ? ' active' : ''}`}>
            {text}<span className="sr"> ({point.label === 'confirmed' ? 'confirmed' : 'unclear'})</span>
          </a>
        )
      })}
    </div>
  )
}
