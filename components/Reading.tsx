'use client'
import { useState } from 'react'
import { app, openBrief, stopReview } from '@/lib/app'
import { decision } from '@/lib/decisions'
import type { DecisionId } from '@/lib/types'

const GUESSES: { id: DecisionId; ask: string; options: string[] }[] = [
  { id: 'pages', ask: 'How many pages would you build?', options: ['1', '3', '5', '8'] },
  { id: 'deadline', ask: 'When would you deliver it?', options: ['7', '14', '21', '30'] },
  { id: 'payments', ask: 'Would it take payments online?', options: ['yes', 'no'] },
  { id: 'text_by', ask: 'Who would write the text?', options: ['client', 'builder'] },
  { id: 'revisions', ask: 'How many rounds of changes would you allow?', options: ['1', '2', '3'] },
]

function GuessFirst() {
  const { guess, ready } = app.use()
  const [at, setAt] = useState(0)
  const next = GUESSES[at]
  const made = Object.keys(guess).length

  const pick = (answer: string) => {
    app.set({ guess: { ...guess, [next.id]: answer } })
    setAt(at + 1)
  }
  return (
    <section className="guess" aria-labelledby="guess-title">
      <h2 id="guess-title">Guess first</h2>
      {next ? (
        <>
          <p>Plan this job from the message alone. Then see which answers the client really gave.</p>
          <p className="guess-ask" aria-live="polite">{next.ask}</p>
          <div className="chips">
            {next.options.map(o => <button key={o} type="button" className="chip" onClick={() => pick(o)}>{decision(next.id)!.show(o)}</button>)}
            <button type="button" className="link" onClick={() => setAt(at + 1)}>Skip</button>
          </div>
        </>
      ) : (
        <p>{made ? `You made ${made} ${made === 1 ? 'guess' : 'guesses'}. We’ll check them against the client’s words.` : 'No guesses. Good habit.'}</p>
      )}
      {ready && <button type="button" className="button yellow" onClick={() => openBrief(ready)}>Open the brief</button>}
    </section>
  )
}

export function Reading() {
  const { draft, step, ready } = app.use()
  const checking = step?.step === 'checking'
  const done = ready || checking ? 5 : step?.done ?? 0
  const status = ready ? 'Your brief is ready' : checking ? 'Checking every quote' : `${done} of 5 readers have finished`

  return (
    <main className="reading night">
      <p className="logo">Readback</p>
      <div className="reading-body">
        <div>
          <h1>{ready ? 'Ready.' : 'Five readers are planning this job.'}</h1>
          <div className="five" aria-hidden>
            {[1, 2, 3, 4, 5].map(n => <span key={n} className={`tent ${n <= done ? 'missing' : 'waiting'}`}>{n}</span>)}
          </div>
          <p role="status">{status}</p>
          <p className="bubble">{draft}</p>
          <button type="button" className="link" onClick={stopReview}>Stop and go back</button>
        </div>
        <GuessFirst />
      </div>
    </main>
  )
}
