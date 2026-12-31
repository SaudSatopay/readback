'use client'
import type { CSSProperties } from 'react'
import { TBC } from '@/lib/brief'
import { edit } from '@/lib/app'
import type { Row } from '@/lib/session'
import { Detail } from './Detail'
import { Fold } from './Fold'
import { Shot } from './Shared'
import { STATE_WORD, Tent } from './Tent'

/** One editable line of the brief. */
function Line({ row, open, place, onOpen }: { row: Row; open: boolean; place: number; onOpen: (id: string | null) => void }) {
  const value = row.typed ?? (row.value === TBC ? '' : row.value)
  return (
    <li id={`row-${row.id}`} style={{ '--i': place } as CSSProperties} className={`row ${row.state}${row.state === 'yours' || (row.state === 'confirmed' && row.point?.from) ? ' cleared' : ''}`}>
      <div className="row-line">
        <button type="button" className="row-toggle" aria-expanded={open} onClick={() => onOpen(open ? null : row.id)}>
          <Shot on={open && row.number !== null}><Tent state={row.state} number={row.number} /></Shot>
          <span><b>{row.title}</b><small>{row.asksYou && row.state === 'unclear' ? 'Your turn' : row.updated ? 'Updated' : row.maybe ? `${STATE_WORD[row.state]}, with a maybe` : STATE_WORD[row.state]}</small></span>
        </button>
        <textarea
          className="row-value" aria-label={row.title} placeholder={TBC} value={value}
          rows={Math.max(1, Math.ceil(value.length / 42))}
          onChange={e => edit(s => ({ edits: { ...s.edits, [row.id]: e.target.value } }))}
        />
      </div>
      <Fold open={open}>{() => <Detail row={row} />}</Fold>
    </li>
  )
}

/** The brief: first what is still open, then what the client settled. Typing never moves a line. */
export function Rows({ rows, open, onOpen }: { rows: Row[]; open: string | null; onOpen: (id: string | null) => void }) {
  const said = rows.filter(r => r.point?.label === 'confirmed')
  const left = rows.filter(r => !said.includes(r))
  const lines = (list: Row[], from: number) => <ul className="rows">{list.map((r, i) => <Line key={r.id} row={r} open={open === r.id} place={from + i} onOpen={onOpen} />)}</ul>
  return (
    <>
      {left.length > 0 && <><h3>Still open</h3>{lines(left, 0)}</>}
      {said.length > 0 && <><h3>Settled by the client</h3>{lines(said, left.length)}</>}
    </>
  )
}
