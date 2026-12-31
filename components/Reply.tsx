'use client'
import { useState } from 'react'
import { edit, sendAnswer } from '@/lib/app'
import { STYLES, type Style } from '@/lib/export'
import type { Session, View } from '@/lib/session'
import { CopyButton } from './Copy'

const NAME: Record<Style, string> = { friendly: 'Friendly', short: 'Short', formal: 'Formal' }

export function Reply({ session, view }: { session: Session; view: View }) {
  const [wanted, setWanted] = useState<Style | null>(null)
  const own = session.reply !== null
  const choose = (style: Style) => (own ? setWanted(style) : edit(() => ({ style })))
  const replace = () => { edit(s => ({ reply: null, style: wanted ?? s.style })); setWanted(null) }

  return (
    <section className="reply" aria-labelledby="reply-title">
      <h2 id="reply-title">Your reply</h2>
      <fieldset className="tabs">
        <legend className="sr">Reply style</legend>
        {STYLES.map(s => (
          <label key={s}>
            <input type="radio" name="style" checked={session.style === s} onChange={() => choose(s)} />
            <span>{NAME[s]}</span>
          </label>
        ))}
      </fieldset>
      <textarea className="reply-text" aria-labelledby="reply-title" value={view.reply} onChange={e => edit(() => ({ reply: e.target.value }))} />
      {own && (
        <p className="reply-own" role="status">
          {wanted ? `The ${NAME[wanted].toLowerCase()} style replaces what you typed.` : 'You edited this, so it no longer follows the questions.'}{' '}
          <button type="button" className="link" onClick={replace}>{wanted ? 'Replace my text' : 'Start again from the questions'}</button>
          {wanted && <>{' '}<button type="button" className="link" onClick={() => setWanted(null)}>Keep my text</button></>}
        </p>
      )}
      <CopyButton text={view.reply} label="Copy reply" className="big wide" onCopy={() => edit(() => ({ sent: view.reply }))} />
    </section>
  )
}

export function ReplyRound() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')

  const send = async () => {
    if (busy) return
    setBusy(true)
    setResult('')
    const cleared = await sendAnswer(text)
    setBusy(false)
    if (!cleared) return setResult('We couldn’t read that answer, so nothing changed. Try again, or type the answers into the brief.')
    const { settled, reopened } = cleared
    if (settled || reopened) setText('')
    const done = settled ? `${settled} ${settled === 1 ? 'point is' : 'points are'} now settled.` : 'That answer didn’t settle any more points.'
    const undone = reopened ? ` ${reopened} ${reopened === 1 ? 'point changed' : 'points changed'} and needs another look.` : ''
    setResult(`${done}${undone} Your reply asks what’s left.`)
  }
  return (
    <section className="round" aria-labelledby="round-title">
      <h2 id="round-title">Client answered?</h2>
      {!open ? <p><button type="button" className="link" onClick={() => setOpen(true)}>Paste the answer</button> and clear the markers.</p> : (
      <form onSubmit={e => { e.preventDefault(); void send() }}>
        <label htmlFor="answer">Client’s answer</label>
        <textarea id="answer" rows={3} autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Paste what they wrote back" maxLength={6000} />
        <button className="button" disabled={busy || text.trim().length < 2}>{busy ? 'Reading the answer' : 'Clear the markers'}</button>
        <p role="status">{result}</p>
      </form>
      )}
    </section>
  )
}
