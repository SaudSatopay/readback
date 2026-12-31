'use client'
import { useEffect, useRef, useState, ViewTransition } from 'react'
import { edit } from '@/lib/app'
import { decision } from '@/lib/decisions'
import type { Row, Session, View } from '@/lib/session'
import { headline, leftOut } from '@/lib/words'
import { CopyButton } from './Copy'
import { Answers, pinAsk, toggleAsk } from './Detail'
import { Message } from './Message'
import { Shade, Shot, Travelling } from './Shared'
import { Strip } from './Strip'

const short = (q: string) => (q.length > 70 ? `${q.slice(0, 68).trimEnd()}…` : q)
const title = (r: Row) => {
  if (r.state === 'confirmed' || r.state === 'yours') return `${r.title}: settled`
  if (r.quote) return `“${short(r.quote)}” doesn’t settle it`
  return `You’re about to guess ${decision(r.id)?.guess ?? r.title.toLowerCase()}`
}

/** The close-up for a row's marker, one for each number up to 12. After the last card: night while questions remain, dawn when nothing is left to ask. */
const shotOf = (r: Row | undefined, open: number) =>
  !r ? (open ? 'start.jpg' : 'dawn.webp') : r.number && r.number <= 12 ? `${r.state === 'unclear' ? 'w' : 'y'}${r.number}.webp` : 'read5.webp'

const isOpen = (r: Row) => r.state === 'unclear' || r.state === 'missing'

interface CardProps { row?: Row; view: View; focus: boolean; next: () => void; onDone: () => void }

/** The words for one point. A new card is made for each point, so nothing typed carries over. */
function Card({ row, view, focus, next, onDone }: CardProps) {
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
        <h2 ref={head} tabIndex={-1}>{count ? 'Your reply is ready' : 'Nothing left to ask'}</h2>
        <p>{count ? `It asks ${count} ${count === 1 ? 'question' : 'questions'}, most important first.` : 'Every point is settled.'}</p>
        <div className="walk-actions">
          <CopyButton text={view.reply} label="Copy reply" className="yellow big wide" onCopy={() => edit(() => ({ sent: view.reply }))} />
          <button type="button" className="button line wide" onClick={onDone}>See the brief</button>
        </div>
      </div>
    )
  }

  const full = !row.asked && view.full
  const askable = row.question && isOpen(row)
  return (
    <div className="words">
      <h2 ref={head} tabIndex={-1}>{title(row)}</h2>
      <Answers row={row} />
      <p>{headline(row)} {row.state === 'missing' && leftOut(row.id)}</p>
      {!isOpen(row)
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
          {askable && full && <p className="small">Your reply already has six questions, and they matter more than this one.</p>}
          <button type="button" className="button yellow big wide" onClick={() => { if (askable && !full) pinAsk(row); next() }}>{askable && !full ? 'Ask this' : 'Next'}</button>
          {askable && <button type="button" className="button line wide" onClick={() => setTyping(true)}>I already know this</button>}
          {askable && !full && <button type="button" className="link" onClick={() => { if (row.asked) toggleAsk(row); next() }}>Don’t ask</button>}
        </div>
      )}
    </div>
  )
}

interface WalkProps {
  session: Session; view: View; at: string | null; turn: (id: string | null) => void
  phone: boolean
  /** True when the user opened this view, so the words should take the keyboard focus. */
  entered: boolean
  onDone: () => void
}

/** One point at a time. The normal view on a phone, and a button away on a computer. */
export function Walk({ session, view, at, turn, phone, entered, onDone }: WalkProps) {
  const bubble = useRef<HTMLDivElement>(null)
  const [first] = useState(at)
  const row = view.rows.find(r => r.id === at)
  const later = view.rows.slice(view.rows.findIndex(r => r.id === at) + 1).find(isOpen)
  const shot = shotOf(row, view.questions.length)
  const nextShot = shotOf(later, view.questions.length)

  // Fetch the next close-up early, so it is there when the card changes.
  useEffect(() => { new Image().src = `/film/${nextShot}` }, [nextShot])
  // Keep the words we're talking about in view.
  useEffect(() => {
    const box = bubble.current, words = box?.querySelector<HTMLElement>('.active')
    if (box) box.scrollTop = words ? words.offsetTop - box.offsetTop - box.clientHeight / 3 : 0
  }, [at])

  return (
    <div className="walk">
      <Shot key={shot}>
        <div className="walk-film" aria-hidden style={{ backgroundImage: `url(/film/${shot}), url(/film/read5.webp)` }} />
      </Shot>
      <Shade />
      {phone && <Strip view={view} active={at} onOpen={turn} />}
      <div className="walk-card">
        <Travelling>
          <div className="bubble" ref={bubble}>
            <Message session={session} onOpen={turn} active={at} />
            {row?.state === 'missing' && <p className="not-there">{row.title}: not in the message</p>}
          </div>
        </Travelling>
        <ViewTransition
          key={at ?? 'end'} default="none"
          enter={{ next: 'words-next', prev: 'words-prev', end: 'words-next', closer: 'words-late', default: 'none' }}
          exit={{ next: 'words-next', prev: 'words-prev', end: 'words-next', away: 'words-late', default: 'none' }}
        >
          <Card row={row} view={view} focus={entered || at !== first} next={() => turn(later?.id ?? null)} onDone={onDone} />
        </ViewTransition>
      </div>
    </div>
  )
}
