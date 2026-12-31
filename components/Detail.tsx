'use client'
import { edit } from '@/lib/app'
import { decision } from '@/lib/decisions'
import type { Row } from '@/lib/session'
import { headline, leftOut, traceLines } from '@/lib/words'

export function Answers({ row }: { row: Row }) {
  const p = row.point, d = decision(row.id)
  if (!p || !d || !p.answers.length) return null
  return (
    <ul className="answers" aria-label="What each reader planned">
      {p.answers.map(a => <li key={a.reader}>{d.show(a.answer)}</li>)}
    </ul>
  )
}

/** Keeps a question in the reply, so that no later choice can push it out. */
export const pinAsk = (row: Row) => edit(s => ({ skipped: s.skipped.filter(x => x !== row.id), pinned: [...s.pinned.filter(x => x !== row.id), row.id] }))

/** Puts a question into the reply, or takes it out. */
export function toggleAsk(row: Row) {
  edit(s => row.asked
    ? { skipped: [...s.skipped, row.id], pinned: s.pinned.filter(x => x !== row.id) }
    : { skipped: s.skipped.filter(x => x !== row.id), pinned: [...s.pinned, row.id] })
}

export function Detail({ row }: { row: Row }) {
  const p = row.point
  const missing = row.state === 'missing'
  const trace = p ? traceLines(p) : []
  return (
    <div className={`detail ${row.state}`}>
      <p className="detail-head">{headline(row)}</p>
      {row.state === 'unclear' && row.quote && <p>They wrote “{row.quote}”.</p>}
      <Answers row={row} />
      {missing && leftOut(row.id) && <p>{leftOut(row.id)}</p>}
      {row.question && row.state !== 'yours' && row.state !== 'confirmed' && (
        <>
          <p><b>{row.asked ? 'We’ll ask:' : 'Not in your reply:'}</b> {row.question}</p>
          <button type="button" className="link" onClick={() => toggleAsk(row)}>{row.asked ? 'Leave this out of the reply' : 'Add this to the reply'}</button>
        </>
      )}
      {trace.length > 0 && (
        <details className="trace">
          <summary>How we decided</summary>
          <dl>{trace.map(t => <div key={t.step}><dt>{t.step}</dt><dd>{t.result}</dd></div>)}</dl>
        </details>
      )}
    </div>
  )
}
