'use client'
import Link from 'next/link'
import { addTransitionType, startTransition, useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { newMessage, startReview } from '@/lib/app'
import { briefToText } from '@/lib/export'
import { decision } from '@/lib/decisions'
import { scoreGuess } from '@/lib/guess'
import { view as work, type Session, type View } from '@/lib/session'
import { Checklist } from './Checklist'
import { CopyButton } from './Copy'
import { Message } from './Message'
import { Reply, ReplyRound } from './Reply'
import { isOpen } from './Detail'
import { Rows } from './Rows'
import { Logo, Scene, Stage, Travelling } from './Shared'
import { useApp } from './state'
import { Stay } from './Stay'
import { Steps } from './Steps'
import { TwoSites } from './TwoSites'
import { Walk } from './Walk'

const PHONE = '(max-width: 767px)'
const usePhone = () => useSyncExternalStore(
  l => { const m = matchMedia(PHONE); m.addEventListener('change', l); return () => m.removeEventListener('change', l) },
  () => matchMedia(PHONE).matches, () => false)

/** Reads the first message again. Not offered once the client has answered, because that would throw their answer away. */
const Again = ({ session, children }: { session: Session; children: string }) =>
  session.round > 1 ? null : <button type="button" className="link" onClick={() => void startReview({ retry: true })}>{children}</button>

function Notices({ session }: { session: Session }) {
  const { mode, scope, failed, readers, older } = session.review
  const { notice } = useApp()
  return (
    <div className="notices">
      {mode === 'rules' && (
        <p className="banner">
          <b>This is backup mode.</b> <span className="extra">The AI didn’t answer, so simple rules read the message. They can confirm only an exact page count or a date. </span>
          <Again session={session}>Try the AI again</Again>
        </p>
      )}
      {notice && <p className="banner" role="alert"><b>The AI still didn’t answer.</b> Your brief is unchanged, so you can keep working on it.</p>}
      {older && <p className="banner"><b>We left out older quoted messages.</b> <span className="extra">If the client’s request is in there, paste that part on its own.</span></p>}
      {failed?.includes('check') && <p className="banner"><b>The quote check failed,</b> so nothing is marked Confirmed. <Again session={session}>Try again</Again></p>}
      {failed?.includes('extract') && <p className="banner"><b>We couldn’t list the extra details</b> the client gave, so only the ten main decisions are here. <Again session={session}>Try again</Again></p>}
      {scope === 'other' && <p className="banner"><b>This may not be a website job.</b> We left out the questions that only fit a website. We don’t know what else this kind of job needs.</p>}
      {mode === 'ai' && readers > 0 && readers < 5 && <p className="banner">{readers} of 5 readers finished. The labels follow the same rules.</p>}
    </div>
  )
}

function Guesses({ session }: { session: Session }) {
  const scored = scoreGuess(session.guess, session.review)
  if (!scored.length) return null
  const said = scored.filter(s => s.saidByClient).length
  return (
    <details className="more guesses" open>
      <summary>Your guesses</summary>
      <p>You guessed {scored.length} {scored.length === 1 ? 'point' : 'points'}. The client had settled {said} of them.</p>
      <ul>{scored.map(s => <li key={s.id}>{decision(s.id)!.title}: {decision(s.id)!.show(s.guess)}, {s.saidByClient ? 'settled by the client' : 'only your guess'}</li>)}</ul>
    </details>
  )
}

function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: 'brief.txt' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Paper({ view }: { view: View }) {
  return (
    <article className="paper" aria-hidden>
      <h1>Project brief</h1>
      <table><tbody>{view.rows.map(r => <tr key={r.id}><th>{r.title}</th><td>{r.value}{r.state === 'yours' && ' (added by us)'}</td></tr>)}</tbody></table>
      <h2>Checklist</h2>
      <ul>{view.checklist.filter(t => t.text.trim()).map(t => <li key={t.id}>{t.done ? '☑' : '☐'} {t.text}</li>)}</ul>
      {view.questions.length > 0 && <><h2>Still to ask</h2><ol>{view.questions.map(q => <li key={q.id}>{q.text}</li>)}</ol></>}
    </article>
  )
}

/**
 * Two steps: the brief shows what is still open, the reply asks for it. Or the walk-through, one point at a time.
 * `landing` drops the phone and the report onto the road once.
 */
export function Result({ session, landing }: { session: Session; landing: boolean }) {
  const phone = usePhone()
  const view = useMemo(() => work(session), [session])
  const [step, setStep] = useState<'brief' | 'reply'>('brief')
  const [open, setOpen] = useState<string | null>(null)
  const [at, setAt] = useState<string | null>(() => view.rows.find(isOpen)?.id ?? null)
  const [walking, setWalking] = useState<boolean | null>(null)
  const walk = walking ?? phone
  const left = view.rows.filter(isOpen).length

  const show = (id: string) => {
    flushSync(() => { setStep('brief'); setOpen(id) })
    const row = document.getElementById(`row-${id}`)
    row?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    row?.querySelector<HTMLElement>('.row-toggle')?.focus({ preventScroll: true })
  }
  const go = (to: 'brief' | 'reply') => { setStep(to); window.scrollTo(0, 0) }
  /** Zooms into a marker, or back out to the brief. */
  const setWalk = (on: boolean, to: 'brief' | 'reply' = 'brief') => startTransition(() => {
    addTransitionType(on ? 'closer' : 'away')
    if (on) setAt(view.rows.find(r => r.id === open && isOpen(r))?.id ?? view.rows.find(isOpen)?.id ?? null)
    else { setStep(to); if (at) setOpen(at) }
    setWalking(on)
  })
  /** Moves to another card. Later points come in from the right, earlier ones from the left. */
  const turn = (id: string | null) => startTransition(() => {
    const place = (x: string | null) => (x === null ? view.rows.length : view.rows.findIndex(r => r.id === x))
    addTransitionType(id === null ? 'end' : place(id) >= place(at) ? 'next' : 'prev')
    setAt(id)
  })

  const leave = useEffectEvent((e: KeyboardEvent) => { if (e.key === 'Escape' && walk && !phone) setWalk(false) })
  useEffect(() => {
    const key = (e: KeyboardEvent) => leave(e)
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  useLayoutEffect(() => { if (walking !== null) window.scrollTo(0, 0) }, [walking])

  return (
    <>
      <Scene>
      <div className={`result${walk ? ' walking' : ''}`}>
        <header className="top">
          <Logo />
          {walk && <Steps rows={view.rows} at={at} turn={turn} />}
          <nav>
            {(walk || left > 0) && <button type="button" className="link" onClick={() => setWalk(!walk, phone ? 'reply' : 'brief')}>{!walk ? 'One at a time' : phone ? 'Skip to reply' : 'See the brief'}</button>}
            {!(phone && walk) && <button type="button" className="link" onClick={newMessage}>New message</button>}
          </nav>
        </header>

        {walk ? (
          <Stage key="walk">
          <main>
            <h1 className="sr">What’s still open, one point at a time</h1>
            <Notices session={session} />
            <Walk session={session} view={view} at={at} turn={turn} entered={walking === true} onDone={() => setWalk(false, 'reply')} />
          </main>
          </Stage>
        ) : (
          <Stage key="brief">
          <main className={`desk${landing && walking === null ? ' landing' : ''}`}>
            <div className="verdict">
              <h1 className="paint">{left ? `${left} ${left === 1 ? 'thing' : 'things'} still open.` : 'Case closed.'}</h1>
              <p>{view.settled} of {view.rows.length} points settled.{session.review.mode === 'saved' && ' This is a saved example.'}</p>
              <Notices session={session} />
            </div>
            <div className="columns">
              <Stay>
                <section className="handset">
                  <div className="handset-bar" aria-hidden><span>23:14</span><i /></div>
                  <h2><span className="face" aria-hidden>C</span>Client</h2>
                  <Travelling><Message session={session} onOpen={show} active={open} /></Travelling>
                </section>
              </Stay>
              <div className="out">
                <div className="folders">
                  <button type="button" aria-pressed={step === 'brief'} onClick={() => setStep('brief')}>The brief</button>
                  <button type="button" aria-pressed={step === 'reply'} onClick={() => setStep('reply')}>Your reply</button>
                </div>
                <section className="sheet" hidden={step !== 'brief'} aria-labelledby="brief-title">
                  <h2 id="brief-title" className="sr">The brief</h2>
                  <Guesses session={session} />
                  <Rows rows={view.rows} open={open} onOpen={setOpen} />
                  <Checklist tasks={view.checklist} />
                  <TwoSites review={session.review} />
                  <details className="more">
                    <summary>Save the brief</summary>
                    <div className="actions">
                      <CopyButton text={briefToText(view)} label="Copy brief" className="line" />
                      <button type="button" className="button line" onClick={() => download(briefToText(view))}>Download</button>
                      <button type="button" className="button line" onClick={() => window.print()}>Print</button>
                    </div>
                  </details>
                  <p className="small">Only the client’s own words can settle a point. <Link href="/proof" transitionTypes={['proof']}>How accurate is it?</Link></p>
                  <div className="onward"><button type="button" className="button yellow big wide" onClick={() => go('reply')}>See your reply</button></div>
                </section>
                <section className="pad" hidden={step !== 'reply'} aria-labelledby="reply-title">
                  <Reply session={session} view={view} />
                  <ReplyRound />
                </section>
              </div>
            </div>
          </main>
          </Stage>
        )}
      </div>
      </Scene>
      <Paper view={view} />
    </>
  )
}
