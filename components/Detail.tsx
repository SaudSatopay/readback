'use client'
import { edit, undoChange } from '@/lib/app'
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

const ROUND = (n: number) => (n <= 1 ? 'first message' : `answer ${n - 1}`)

/** What the client had settled before, oldest first. Nothing is lost when they change their mind. */
function History({ row }: { row: Row }) {
  return (
    <div className="history">
      <ol aria-label="Earlier answers">
        {row.was.map((w, i) => <li key={i}><s>{w.words}</s> <small>{w.by === 'you' ? 'You put the older answer back' : `Changed in the client’s ${ROUND(w.round)}`}</small></li>)}
        <li><b>{row.updated || row.state === 'confirmed' ? row.value : row.quote}</b> <small>{row.state === 'confirmed' ? 'Now' : 'Not settled yet'}</small></li>
      </ol>
      {row.updated && <p>Check if this changes your price.</p>}
      <button type="button" className="link" onClick={() => undoChange(row.id)}>Go back to “{row.was.at(-1)!.words}”</button>
    </div>
  )
}

/** One line of the brief, opened: what the client said, what we'll ask, and the working behind it. */
export function Detail({ row }: { row: Row }) {
  const open = isOpen(row)
  const trace = row.point ? traceLines(row.point) : []
  return (
    <div className="detail">
      {!open && <p>{headline(row)}</p>}
      {row.maybe && <p><b>Only a maybe:</b> “{row.maybe}” Nothing changed.</p>}
      {row.was.length > 0 && <History row={row} />}
      {row.state === 'unclear' && row.quote && <p>They wrote “{row.quote}”{row.point?.also && <> and also “{row.point.also.quote}”</>}.</p>}
      {row.state === 'missing' && <p>The message doesn’t mention this.</p>}
      {row.asksYou && open && <p><b>They asked you this.</b> Type your answer in the brief, and your reply will include it.</p>}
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
