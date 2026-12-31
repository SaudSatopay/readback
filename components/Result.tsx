'use client'
import Link from 'next/link'
import { addTransitionType, startTransition, useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { newMessage, startReview } from '@/lib/app'
import { briefToText } from '@/lib/export'
import { decision } from '@/lib/decisions'
import { scoreGuess } from '@/lib/guess'
import { view as work, type Row, type Session, type View } from '@/lib/session'
import { Checklist } from './Checklist'
import { CopyButton } from './Copy'
import { Message } from './Message'
import { Reply, ReplyRound } from './Reply'
import { Rows } from './Rows'
import { Logo, Scene, Stage, Travelling } from './Shared'
import { useApp } from './state'
import { Stay } from './Stay'
import { Strip } from './Strip'
import { TwoSites } from './TwoSites'
import { Walk } from './Walk'

const PHONE = '(max-width: 767px)'
const usePhone = () => useSyncExternalStore(
  l => { const m = matchMedia(PHONE); m.addEventListener('change', l); return () => m.removeEventListener('change', l) },
  () => matchMedia(PHONE).matches, () => false)

function Notices({ session }: { session: Session }) {
  const { mode, scope, failed, readers, older } = session.review
  const { notice } = useApp()
  return (
    <div className="notices">
      {mode === 'rules' && (
        <p className="banner">
          <b>This is backup mode.</b> <span className="more">The AI didn’t answer, so simple rules read the message. They can confirm only an exact page count or a date. </span>
          <button type="button" className="link" onClick={() => void startReview({ retry: true })}>Try the AI again</button>
        </p>
      )}
      {notice && <p className="banner" role="alert"><b>The AI still didn’t answer.</b> Your brief is unchanged, so you can keep working on it.</p>}
      {older && <p className="banner"><b>We left out older quoted messages.</b> <span className="more">If the client’s request is in there, paste that part on its own.</span></p>}
      {mode === 'saved' && <p className="banner"><b>Saved result.</b> <span className="more">The AI read this example earlier. Paste your own message to run it live.</span></p>}
      {failed?.includes('check') && <p className="banner"><b>The quote check failed,</b> so nothing is marked Confirmed. <button type="button" className="link" onClick={() => void startReview({ retry: true })}>Try again</button></p>}
      {failed?.includes('extract') && <p className="banner"><b>We couldn’t list the extra details</b> the client gave, so only the nine main decisions are here. <button type="button" className="link" onClick={() => void startReview({ retry: true })}>Try again</button></p>}
      {scope === 'other' && <p className="banner"><b>This may not be a website job.</b> We only know which questions to ask about websites.</p>}
      {mode === 'ai' && readers > 0 && readers < 5 && <p className="banner">{readers} of 5 readers finished. The labels follow the same rules.</p>}
    </div>
  )
}

function Guesses({ session }: { session: Session }) {
  const scored = scoreGuess(session.guess, session.review)
  if (!scored.length) return null
  const said = scored.filter(s => s.saidByClient).length
  return (
    <div className="guesses">
      <p>You guessed {scored.length} {scored.length === 1 ? 'point' : 'points'}. The client had settled {said} of them.</p>
      <ul>{scored.map(s => <li key={s.id} className={s.saidByClient ? 'said' : ''}>{decision(s.id)!.title}: {decision(s.id)!.show(s.guess)} <small>{s.saidByClient ? 'settled by the client' : 'your guess'}</small></li>)}</ul>
    </div>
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

const isOpen = (r: Row) => r.state === 'unclear' || r.state === 'missing'

/** The brief, or the walk-through. `landing` drops the phone, the report and the pad onto the road once. */
export function Result({ session, landing }: { session: Session; landing: boolean }) {
  const phone = usePhone()
  const view = useMemo(() => work(session), [session])
  const [open, setOpen] = useState<string | null>(() => view.rows.find(r => r.number === 1)?.id ?? null)
  const [at, setAt] = useState<string | null>(() => view.rows.find(isOpen)?.id ?? null)
  const [walking, setWalking] = useState<boolean | null>(null)
  const walk = walking ?? phone

  const show = (id: string) => {
    setOpen(id)
    const row = document.getElementById(`row-${id}`)
    row?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    row?.querySelector<HTMLElement>('.row-toggle')?.focus({ preventScroll: true })
  }
  /** Zooms into a marker, or back out to its line in the brief. */
  const setWalk = (on: boolean) => startTransition(() => {
    addTransitionType(on ? 'closer' : 'away')
    if (on) setAt(view.rows.find(r => r.id === open && isOpen(r))?.id ?? view.rows.find(isOpen)?.id ?? null)
    else if (at) setOpen(at)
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
          {!(phone && walk) && <Strip view={view} active={walk ? at : open} onOpen={walk ? turn : show} />}
          <nav>
            <button type="button" className={phone && walk ? 'link' : 'button dark'} onClick={() => setWalk(!walk)}>{walk ? 'Brief and reply' : 'Walk me through it'}</button>
            <button type="button" className={phone ? 'link' : 'button dark'} onClick={newMessage} aria-label="New message">{phone ? 'New' : 'New message'}</button>
          </nav>
        </header>

        {walk ? (
          <Stage key="walk">
          <main>
            <h1 className="sr">Review, one point at a time</h1>
            <Notices session={session} />
            <Walk session={session} view={view} at={at} turn={turn} phone={phone} entered={walking === true} onDone={() => setWalk(false)} />
          </main>
          </Stage>
        ) : (
          <Stage key="brief">
          <main className={`columns${landing && walking === null ? ' landing' : ''}`}>
            <h1 className="sr">Review of the client’s message</h1>
            <Stay>
              <section className="handset">
                <div className="handset-bar" aria-hidden><span>23:14</span><i /></div>
                <h2><span className="face" aria-hidden>C</span>Client</h2>
                <Travelling><Message session={session} onOpen={show} active={open} /></Travelling>
                <p className="delivered" aria-hidden>Delivered</p>
              </section>
              <TwoSites review={session.review} />
            </Stay>
            <section className="sheet" aria-labelledby="brief-title">
              {view.settled === view.rows.length && <p className="stamp">All settled</p>}
              <h2 id="brief-title">The brief</h2>
              <Notices session={session} />
              <Guesses session={session} />
              <Rows rows={view.rows} open={open} onOpen={setOpen} />
              <Checklist tasks={view.checklist} />
              <div className="actions">
                <CopyButton text={briefToText(view)} label="Copy brief" className="line" />
                <button type="button" className="button line" onClick={() => download(briefToText(view))}>Download</button>
                <button type="button" className="button line" onClick={() => window.print()}>Print</button>
              </div>
              <p className="small">Only the client’s own words can confirm a point. <Link href="/proof" transitionTypes={['proof']}>How accurate is it?</Link></p>
            </section>
            <Stay>
              <Reply session={session} view={view} />
              <ReplyRound />
            </Stay>
          </main>
          </Stage>
        )}
      </div>
      </Scene>
      <Paper view={view} />
    </>
  )
}
