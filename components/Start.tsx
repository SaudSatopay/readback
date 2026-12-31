'use client'
import Link from 'next/link'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { app, backupMode, lastBrief, openSample, startReview, type Notice } from '@/lib/app'
import { MAX_LENGTH } from '@/lib/limits'
import { SAMPLES } from '@/lib/samples'
import { Film } from './Film'
import { Logo, prefetch, Scene, Travelling } from './Shared'
import { useApp } from './state'

const NOTICE: Record<Notice, string> = {
  too_short: 'Paste at least 20 characters. One sentence from the client is enough.',
  too_long: 'That’s over 6,000 characters. Paste only the part about the project.',
  bad_request: 'We couldn’t read that text. Copy it again and paste it here.',
  rate_limited: 'That’s a lot of messages from one connection. Wait ten minutes, or use backup mode now.',
  offline: 'We lost the connection. Check your internet and try again, or use backup mode now.',
  server: 'The server didn’t answer. Try again, or use backup mode now.',
  not_a_request: 'This text doesn’t ask for any work. Paste the message where the client says what they want.',
}
const CAN_BACK_UP: Notice[] = ['rate_limited', 'offline', 'server']

export function Start() {
  const { draft, last, notice } = useApp()
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (notice) box.current?.focus() }, [notice])
  useEffect(() => {
    const t = setTimeout(prefetch, 1500, [0, 1, 2, 3, 4, 5].map(n => `read${n}.webp`))
    return () => clearTimeout(t)
  }, [])

  const send = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void startReview()
  }

  return (
    <Scene>
    <main className="start">
      <Film />
      <div className="start-form">
        <Logo />
        <h1 className="paint">Nobody said it.</h1>
        <p className="lead">Paste your client’s message. We find what they forgot to tell you, and write the reply that asks.</p>

        <form onSubmit={e => { e.preventDefault(); void startReview() }}>
          <label htmlFor="message" className="sr">Client’s message</label>
          <Travelling>
          <textarea
            id="message" ref={box} value={draft} onKeyDown={send}
            onChange={e => app.set({ draft: e.target.value, notice: null })}
            placeholder="Paste the client’s email or chat here"
            aria-invalid={notice === 'too_short' || notice === 'too_long'}
          />
          </Travelling>
          {draft.length > MAX_LENGTH - 500 && <p className="count">{draft.length.toLocaleString('en-IN')} of 6,000 characters</p>}
          <div role="alert" className="notice" hidden={!notice}>
            {notice && <p>{NOTICE[notice]}</p>}
            {notice && CAN_BACK_UP.includes(notice) && <button type="button" className="link" onClick={backupMode}>Use backup mode</button>}
            {notice === 'not_a_request' && <button type="button" className="link" onClick={() => void startReview({ anyway: true })}>Review it anyway</button>}
          </div>
          <div className="start-actions">
            <button className="button yellow big">Find what’s missing</button>
            <p>
              Or try an example:{' '}
              {SAMPLES.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && ', '}
                  <button type="button" className="link" onClick={() => openSample(s)}>{s.title}</button>
                </span>
              ))}
            </p>
          </div>
          {last && <p className="put-aside"><button type="button" className="link" onClick={lastBrief}>Go back to your last brief</button></p>}
        </form>

        <footer>
          <details>
            <summary>What happens to this text?</summary>
            <p id="message-note">We store nothing. We hide emails, phone numbers and links first. The AI provider may keep the cleaned text for up to 30 days.</p>
          </details>
          <Link href="/proof" transitionTypes={['proof']}>How accurate is it?</Link>
        </footer>
      </div>
    </main>
    </Scene>
  )
}
