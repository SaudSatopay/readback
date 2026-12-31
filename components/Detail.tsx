'use client'
import { edit } from '@/lib/app'
import type { Row } from '@/lib/session'
import { headline, leftOut, traceLines } from '@/lib/words'

/** Keeps a question in the reply, so that no later choice can push it out. */
export const pinAsk = (row: Row) => edit(s => ({ skipped: s.skipped.filter(x => x !== row.id), pinned: [...s.pinned.filter(x => x !== row.id), row.id] }))

/** Puts a question into the reply, or takes it out. */
export function toggleAsk(row: Row) {
  edit(s => row.asked
    ? { skipped: [...s.skipped, row.id], pinned: s.pinned.filter(x => x !== row.id) }
    : { skipped: s.skipped.filter(x => x !== row.id), pinned: [...s.pinned, row.id] })
}

export const isOpen = (r: Row) => r.state === 'unclear' || r.state === 'missing'

/** One line of the brief, opened: what the client said, what we'll ask, and the working behind it. */
export function Detail({ row }: { row: Row }) {
  const open = isOpen(row)
  const trace = row.point ? traceLines(row.point) : []
  return (
    <div className="detail">
      {!open && <p>{headline(row)}</p>}
      {row.state === 'unclear' && row.quote && <p>They wrote “{row.quote}”.</p>}
      {row.state === 'missing' && <p>The message doesn’t mention this.</p>}
      {open && row.question && (
        <>
          <p><b>{row.asked ? 'Your reply asks:' : 'Not in your reply:'}</b> {row.question}</p>
          <button type="button" className="link" onClick={() => toggleAsk(row)}>{row.asked ? 'Don’t ask this' : 'Ask this'}</button>
        </>
      )}
      {(open || trace.length > 0) && (
        <details className="trace">
          <summary>How we decided</summary>
          {open && <p>{headline(row)} {row.state === 'missing' && leftOut(row.id)}</p>}
          <dl>{trace.map(t => <div key={t.step}><dt>{t.step}</dt><dd>{t.result}</dd></div>)}</dl>
        </details>
      )}
    </div>
  )
}
