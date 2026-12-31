'use client'
import type { CSSProperties } from 'react'
import { TBC } from '@/lib/brief'
import { edit } from '@/lib/app'
import type { Row } from '@/lib/session'
import { Detail } from './Detail'
import { Fold } from './Fold'
import { Shot } from './Shared'
import { STATE_WORD, Tent } from './Tent'

/** The brief, one editable line for each point. */
export function Rows({ rows, open, onOpen }: { rows: Row[]; open: string | null; onOpen: (id: string | null) => void }) {
  return (
    <ul className="rows">
      {rows.map((r, i) => {
        const isOpen = open === r.id
        const value = r.value === TBC ? '' : r.value
        return (
          <li key={r.id} id={`row-${r.id}`} style={{ '--i': i } as CSSProperties} className={`row ${r.state}${r.state === 'yours' || (r.state === 'confirmed' && r.point?.from) ? ' cleared' : ''}`}>
            <div className="row-line">
              <button type="button" className="row-toggle" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : r.id)}>
                <Shot on={r.id === open && r.number !== null}><Tent state={r.state} number={r.number} /></Shot>
                <span><b>{r.title}</b><small>{STATE_WORD[r.state]}</small></span>
              </button>
              <textarea
                className="row-value" aria-label={r.title} placeholder={TBC} value={value}
                rows={Math.max(1, Math.ceil(value.length / 42))}
                onChange={e => edit(s => ({ edits: { ...s.edits, [r.id]: e.target.value } }))}
              />
            </div>
            <Fold open={isOpen}>{() => <Detail row={r} />}</Fold>
          </li>
        )
      })}
    </ul>
  )
}
