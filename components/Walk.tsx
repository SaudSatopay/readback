'use client'
import { useEffect, useRef, useState } from 'react'
import { edit } from '@/lib/app'
import { decision } from '@/lib/decisions'
import type { Row, Session, View } from '@/lib/session'
import { headline, leftOut } from '@/lib/words'
import { CopyButton } from './Copy'
import { Answers, pinAsk, toggleAsk } from './Detail'
import { Message } from './Message'
import { Strip } from './Strip'

const short = (q: string) => (q.length > 70 ? `${q.slice(0, 68).trimEnd()}…` : q)
const title = (r: Row) => {
  if (r.state === 'confirmed' || r.state === 'yours') return `${r.title}: settled`
  if (r.quote) return `“${short(r.quote)}” doesn’t settle it`
  return `You’re about to guess ${decision(r.id)?.guess ?? r.title.toLowerCase()}`
}

/** One point at a time. The normal view on a phone, and a button away on a computer. */
export function Walk({ session, view, onDone }: { session: Session; view: View; onDone: () => void }) {
  const first = view.rows.find(r => r.state === 'unclear' || r.state === 'missing')?.id ?? null
  const [at, setAt] = useState<string | null>(first)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const head = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const bubble = useRef<HTMLDivElement>(null)
  const row = view.rows.find(r => r.id === at)

  useEffect(() => {
    if (moved.current) head.current?.focus({ preventScroll: true })
    // Keep the words we're talking about in view.
    const box = bubble.current, words = box?.querySelector<HTMLElement>('.active')
    if (box) box.scrollTop = words ? words.offsetTop - box.offsetTop - box.clientHeight / 3 : 0
  }, [at])

  const go = (id: string | null) => { moved.current = true; setTyping(false); setText(''); setAt(id) }
  const next = () => {
    const i = view.rows.findIndex(r => r.id === at)
    go(view.rows.slice(i + 1).find(r => r.state === 'unclear' || r.state === 'missing')?.id ?? null)
  }
  const save = () => {
    if (row && text.trim()) edit(s => ({ edits: { ...s.edits, [row.id]: text.trim() } }))
    next()
  }

  const shot = !row ? 'dawn' : row.number && row.number <= 12 ? `${row.state === 'unclear' ? 'w' : 'y'}${row.number}` : 'read5'
  const full = row && !row.asked && view.full

  return (
    <div className="walk">
      <div key={shot} className={`walk-film${row ? '' : ' dawn'}`} aria-hidden style={{ backgroundImage: `url(/film/${shot}.webp)` }} />
      <Strip view={view} active={at} onOpen={go} />
      <div className="walk-card">
        <div className="bubble" ref={bubble}>
          <Message session={session} onOpen={go} active={at} />
          {row?.state === 'missing' && <p className="not-there">{row.title}: not in the message</p>}
        </div>
        {!row ? (
          <>
            <h2 ref={head} tabIndex={-1}>{view.questions.length ? 'Your reply is ready' : 'Nothing left to ask'}</h2>
            <p>{view.questions.length ? `It asks ${view.questions.length} ${view.questions.length === 1 ? 'question' : 'questions'}, most important first.` : 'Every point is settled.'}</p>
            <div className="walk-actions">
              <CopyButton text={view.reply} label="Copy reply" className="yellow big wide" onCopy={() => edit(() => ({ sent: view.reply }))} />
              <button type="button" className="button line wide" onClick={onDone}>See the brief</button>
            </div>
          </>
        ) : (
          <>
            <h2 ref={head} tabIndex={-1}>{title(row)}</h2>
            <Answers row={row} />
            <p>{headline(row)} {row.state === 'missing' && leftOut(row.id)}</p>
            {row.state === 'confirmed' || row.state === 'yours'
              ? <p>In your brief: “{row.value}”</p>
              : row.question && <p><b>{row.asked ? 'We’ll ask:' : full ? 'Not asked:' : 'We could ask:'}</b> {row.question}</p>}
            {typing ? (
              <form className="walk-actions" onSubmit={e => { e.preventDefault(); save() }}>
                <label htmlFor="known">Your answer</label>
                {/* The user just asked for this field. */}
                <input id="known" autoFocus value={text} onChange={e => setText(e.target.value)} />
                <button className="button yellow big wide">Save</button>
              </form>
            ) : (
              <div className="walk-actions">
                {row.question && row.state !== 'yours' && row.state !== 'confirmed' ? (
                  <>
                    {full && <p className="small">Your reply already has six questions, and they matter more than this one.</p>}
                    <button type="button" className="button yellow big wide" onClick={() => { if (!full) pinAsk(row); next() }}>{full ? 'Next' : 'Ask this'}</button>
                    <button type="button" className="button line wide" onClick={() => setTyping(true)}>I already know this</button>
                    {!full && <button type="button" className="link" onClick={() => { if (row.asked) toggleAsk(row); next() }}>Don’t ask</button>}
                  </>
                ) : <button type="button" className="button yellow big wide" onClick={next}>Next</button>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
