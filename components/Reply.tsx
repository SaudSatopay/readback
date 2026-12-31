'use client'
import { useState } from 'react'
import { offers, toggleOffer } from '@/lib/also-ask'
import { edit, sendAnswer } from '@/lib/app'
import { STYLES, type Style } from '@/lib/export'
import type { Session, View } from '@/lib/session'
import { outcome } from '@/lib/words'
import { CopyButton } from './Copy'
import { isOpen } from './Detail'

const NAME: Record<Style, string> = { friendly: 'Friendly', short: 'Short', formal: 'Formal' }

export function Reply({ session, view }: { session: Session; view: View }) {
  const [wanted, setWanted] = useState<Style | null>(null)
  const own = session.reply !== null
  const left = view.rows.filter(r => isOpen(r) && r.question && !r.asked).length
  // With six questions kept by hand, one more would find no place.
  const more = own ? [] : offers(session).filter(o => o.on || !view.full)
  const choose = (style: Style) => (own ? setWanted(style) : edit(() => ({ style })))
  const replace = () => { edit(s => ({ reply: null, style: wanted ?? s.style })); setWanted(null) }

  return (
    <>
      <h2 id="reply-title" className="sr">Your reply</h2>
      <fieldset className="tabs">
        <legend>Tone</legend>
        {STYLES.map(s => (
          <label key={s}>
            <input type="radio" name="style" checked={session.style === s} onChange={() => choose(s)} />
            <span>{NAME[s]}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint">You can change anything here.</p>
      <textarea className="reply-text" aria-labelledby="reply-title" value={view.reply} onChange={e => edit(() => ({ reply: e.target.value }))} />
      {own && (
        <p className="reply-own" role="status">
          {wanted ? `The ${NAME[wanted].toLowerCase()} style replaces what you typed.` : 'This is your own version now, so new answers won’t change it.'}{' '}
          <button type="button" className="link" onClick={replace}>{wanted ? 'Replace my text' : 'Go back to ours'}</button>
          {wanted && <>{' '}<button type="button" className="link" onClick={() => setWanted(null)}>Keep my text</button></>}
        </p>
      )}
      {!own && left > 0 && <p className="left-over">These are the {view.questions.length} that matter most. {left === 1 ? 'One more is' : `${left} more are`} in the brief, where you can add {left === 1 ? 'it' : 'them'}.</p>}
      {!own && view.waiting.length > 0 && <p className="left-over"><b>They asked you:</b> {view.waiting.map(q => `“${q}”`).join(' ')} Your reply doesn’t answer {view.waiting.length === 1 ? 'that' : 'those'} yet. Type your answer in the brief, or add it above.</p>}
      {more.length > 0 && (
        <div className="chips also" role="group" aria-label="Also ask about">
          <span aria-hidden>Also ask about</span>
          {more.map(o => <button key={o.id} type="button" className="chip" aria-pressed={o.on} onClick={() => edit(s => toggleOffer(s, o.id))}>{o.title}</button>)}
        </div>
      )}
      <CopyButton text={view.reply} label="Copy reply" className="big wide" onCopy={() => edit(() => ({ sent: view.reply }))} />
    </>
  )
}

export function ReplyRound() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [unused, setUnused] = useState<string[]>([])

  const send = async () => {
    if (busy) return
    setBusy(true)
    setResult('')
    setUnused([])
    const done = await sendAnswer(text)
    setBusy(false)
    if (!done) return setResult('We couldn’t read that answer, so nothing changed. Try again, or type the answers into the brief.')
    if (done.settled || done.updated || done.reopened || done.added || done.maybe) setText('')
    setUnused(done.unused)
    setResult(outcome(done))
  }
  return (
    <section className="round" aria-label="They wrote back">
      {!open ? <p>They wrote back? <button type="button" className="link" onClick={() => setOpen(true)}>Paste their answer</button></p> : (
      <form onSubmit={e => { e.preventDefault(); void send() }}>
        <label htmlFor="answer">Client’s answer</label>
        <textarea id="answer" rows={3} autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Paste what they wrote back" maxLength={6000} />
        <button className="button line" disabled={busy || text.trim().length < 2}>{busy ? 'Reading the answer' : 'Update the brief'}</button>
        <p role="status">{result}</p>
        {unused.length > 0 && (
          <details>
            <summary>{unused.length === 1 ? 'One part changed nothing' : `${unused.length} parts changed nothing`}</summary>
            <ul>{unused.map(s => <li key={s}>“{s}”</li>)}</ul>
          </details>
        )}
      </form>
      )}
    </section>
  )
}
