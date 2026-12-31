'use client'
import { useEffect, useState } from 'react'
import { app, openBrief, stopReview } from '@/lib/app'
import { decision } from '@/lib/decisions'
import type { DecisionId } from '@/lib/types'
import { Logo, prefetch, Scene, Travelling } from './Shared'
import { useApp } from './state'

const GUESSES: { id: DecisionId; ask: string; options: string[] }[] = [
  { id: 'pages', ask: 'How many pages would you build?', options: ['1', '3', '5', '8'] },
  { id: 'deadline', ask: 'When would you deliver it?', options: ['7', '14', '21', '30'] },
  { id: 'payments', ask: 'Would it take payments online?', options: ['yes', 'no'] },
  { id: 'text_by', ask: 'Who would write the text?', options: ['client', 'builder'] },
  { id: 'revisions', ask: 'How many rounds of changes would you allow?', options: ['1', '2', '3'] },
]

/** Something to do while waiting. It stays closed until the user wants it, and then the brief waits for them. */
function GuessFirst() {
  const { guess, guessing, ready } = useApp()
  const [at, setAt] = useState(0)
  const next = GUESSES[at]
  const made = Object.keys(guess).length

  if (!guessing) return <button type="button" className="link" onClick={() => app.set({ guessing: true })}>Make your own guess while you wait</button>
  const pick = (answer: string) => {
    app.set({ guess: { ...guess, [next.id]: answer } })
    setAt(at + 1)
  }
  return (
    <section className="guess" aria-label="Guess first">
      {next ? (
        <>
          <p key={next.id} className="guess-ask turn" aria-live="polite">{next.ask}</p>
          <div key={`${next.id}-options`} className="chips turn">
            {next.options.map(o => <button key={o} type="button" className="chip" onClick={() => pick(o)}>{decision(next.id)!.show(o)}</button>)}
            <button type="button" className="link" onClick={() => setAt(at + 1)}>Skip</button>
          </div>
        </>
      ) : (
        <p>{made ? 'Now see which of your guesses the client really said.' : 'No guesses. Good habit.'}</p>
      )}
      {ready && <button type="button" className="button yellow" onClick={() => openBrief(ready)}>Open the brief</button>}
    </section>
  )
}

export function Reading() {
  const { draft, step, ready } = useApp()
  useEffect(() => prefetch(['desk.webp', 'phone.webp', 'sheet.webp', 'pad.webp', 'markers-m.webp', 'markers-s.webp', 'w1.webp', 'y1.webp']), [])
  const checking = step?.step === 'checking'
  const done = ready || checking ? 5 : step?.done ?? 0
  const status = ready ? 'Every quote is checked' : checking ? 'Now checking every quote against the message' : `${done} of 5 AI readers have finished`

  return (
    <Scene>
    <main className="reading">
      <div className="reading-film" aria-hidden>
        {[0, 1, 2, 3, 4, 5].map(n => <div key={n} className={n <= done ? 'lit' : ''} style={{ backgroundImage: `url(/film/read${n}.webp)` }} />)}
      </div>
      <Logo />
      <div className="reading-words">
        <h1 className="paint">{ready ? 'Your brief is ready.' : 'Reading it five times.'}</h1>
        <p role="status">{status}</p>
        <Travelling><p className="bubble">{draft}</p></Travelling>
        <GuessFirst />
        {!ready && <button type="button" className="link quiet" onClick={stopReview}>Stop</button>}
      </div>
    </main>
    </Scene>
  )
}
