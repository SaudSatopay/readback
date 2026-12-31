'use client'
import { useEffect, useRef, useState, ViewTransition } from 'react'
import { sentenceSpan } from '@/lib/context'
import { edit } from '@/lib/app'
import type { Row, Session, View } from '@/lib/session'
import { headline, leftOut, painted } from '@/lib/words'
import { CopyButton } from './Copy'
import { isOpen, pinAsk, toggleAsk } from './Detail'
import { Shade, Shot } from './Shared'

/** The close-up for a row's marker, one for each number up to 12. After the last card: night while questions remain, dawn when nothing is left to ask. */
const shotOf = (r: Row | undefined, open: number) =>
  !r ? (open ? 'start.jpg' : 'dawn.webp') : r.number && r.number <= 12 ? `${r.state === 'unclear' ? 'w' : 'y'}${r.number}.webp` : 'read5.webp'

/** The client's own sentence, with the words in question marked. */
function Sentence({ message, quote }: { message: string; quote: string }) {
  const start = message.indexOf(quote)
  if (start < 0) return null
  const end = start + quote.length
  const s = sentenceSpan(message, { start, end })
  const before = message.slice(s.start, start), after = message.slice(end, s.end)
  if (!before.trim() && after.trim().length < 2) return null
  return (
    <p className="bubble">
      {before.length > 90 ? `…${before.slice(-70).replace(/^\S*/, '')}` : before}<mark>{quote}</mark>{after.length > 90 ? `${after.slice(0, 70).replace(/\S*$/, '')}…` : after}
    </p>
  )
}

interface CardProps { message: string; row?: Row; view: View; focus: boolean; next: () => void; onDone: () => void; /** Only on the first card: straight to the reply. */ skip?: () => void }

/** The words for one point: what is wrong, and what we'll ask. A new card is made for each point, so nothing typed carries over. */
function Card({ message, row, view, focus, next, onDone, skip }: CardProps) {
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (focus) head.current?.focus({ preventScroll: true }) }, [focus])

  const save = () => {
    if (row && text.trim()) edit(s => ({ edits: { ...s.edits, [row.id]: text.trim() } }))
    next()
  }
  const count = view.questions.length

  if (!row) {
    return (
      <div className="words">
        <h2 ref={head} tabIndex={-1} className="paint">{count ? 'Now ask them.' : 'Case closed.'}</h2>
        <div className="tag">
          <p className="ask">{count ? `Your reply is written. It asks the ${count === 1 ? 'one question' : `${count} questions`} that ${count === 1 ? 'matters' : 'matter'} most.` : 'Every point on our list is settled. Read the brief once more before you start.'}</p>
        </div>
        <div className="walk-actions">
          <CopyButton text={view.reply} label="Copy reply" className="yellow big wide" onCopy={() => edit(() => ({ sent: view.reply }))} />
          <button type="button" className="link" onClick={onDone}>Read it first</button>
        </div>
      </div>
    )
  }

  const full = !row.asked && view.full
  const askable = row.question && isOpen(row)
  const line = painted(row)
  return (
    <div className="words">
      {row.state === 'unclear' && row.quote && <Sentence message={message} quote={row.quote} />}
      <h2 ref={head} tabIndex={-1} className={line.length > 34 ? 'paint long' : 'paint'}>{line}</h2>
      <div className="tag">
        <h3>{!isOpen(row) ? 'In your brief' : row.asksYou ? 'They want to know' : row.asked ? 'Your reply will ask' : full ? 'Not in your reply, which already has six questions' : 'You could ask'}</h3>
        <p className="ask">{!isOpen(row) ? row.value : row.asksYou ? row.quote : row.question}</p>
      </div>
      {typing ? (
        <form className="walk-actions" onSubmit={e => { e.preventDefault(); save() }}>
          <label htmlFor="known">Your answer</label>
          {/* The user just asked for this field. */}
          <input id="known" autoFocus value={text} onChange={e => setText(e.target.value)} />
          <button className="button yellow big wide">Save</button>
        </form>
      ) : (
        <div className="walk-actions">
          {row.asksYou && isOpen(row)
            ? <><button type="button" className="button yellow big wide" onClick={() => setTyping(true)}>Answer it</button><button type="button" className="link" onClick={next}>Later</button></>
            : <button type="button" className="button yellow big wide" onClick={() => { if (askable && !full) pinAsk(row); next() }}>{askable && !full ? 'Ask this' : 'Next'}</button>}
          {askable && <button type="button" className="link" onClick={() => setTyping(true)}>I know the answer</button>}
          {askable && !full && <button type="button" className="link" onClick={() => { if (row.asked) toggleAsk(row); next() }}>Don’t ask</button>}
          {skip && <button type="button" className="link" onClick={skip}>Skip to your reply</button>}
        </div>
      )}
      {isOpen(row) && (
        <details className="why">
          <summary>Why this matters</summary>
          <p>{headline(row)} {row.state === 'missing' && leftOut(row.id)}</p>
        </details>
      )}
    </div>
  )
}

interface WalkProps {
  session: Session; view: View; at: string | null; turn: (id: string | null) => void
  /** True when the user opened this view, so the words should take the keyboard focus. */
  entered: boolean
  onDone: () => void
}

/** One point at a time. The normal view on a phone, and a button away on a computer. */
export function Walk({ session, view, at, turn, entered, onDone }: WalkProps) {
  const [first] = useState(at)
  const row = view.rows.find(r => r.id === at)
  const later = view.rows.slice(view.rows.findIndex(r => r.id === at) + 1).find(isOpen)
  const shot = shotOf(row, view.questions.length)
  const nextShot = shotOf(later, view.questions.length)

  // Fetch the next close-up early, so it is there when the card changes.
  useEffect(() => { new Image().src = `/film/${nextShot}` }, [nextShot])

  return (
    <div className="walk">
      <Shot key={shot}>
        <div className="walk-film" aria-hidden style={{ backgroundImage: `url(/film/${shot}), url(/film/read5.webp)` }} />
      </Shot>
      <Shade />
      <div className="walk-card">
        <ViewTransition
          key={at ?? 'end'} default="none"
          enter={{ next: 'words-next', prev: 'words-prev', end: 'words-next', closer: 'words-late', default: 'none' }}
          exit={{ next: 'words-next', prev: 'words-prev', end: 'words-next', away: 'words-late', default: 'none' }}
        >
          <Card message={session.message} row={row} view={view} focus={entered || at !== first} next={() => turn(later?.id ?? null)} onDone={onDone} skip={at === first && later ? onDone : undefined} />
        </ViewTransition>
      </div>
    </div>
  )
}
