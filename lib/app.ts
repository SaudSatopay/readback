import { mergeReply } from './merge'
import { checkMessage, type InputError } from './limits'
import { mask } from './mask'
import { requestReview, RequestError, withOriginalWords, type RequestCode } from './request'
import type { Step } from './review'
import { rulesOnly } from './rules-only'
import type { Sample } from './samples'
import { newSession, view, type Session } from './session'
import { createStore } from './store'
import type { Point, Review } from './types'

export type Notice = RequestCode | 'not_a_request'

interface AppState {
  screen: 'start' | 'reading' | 'result'
  draft: string
  notice: Notice | null
  step: Step | null
  /** A finished review that waits while the user is still guessing. */
  ready: Review | null
  guess: Session['guess']
  session: Session | null
}

const FIRST: AppState = { screen: 'start', draft: '', notice: null, step: null, ready: null, guess: {}, session: null }
const KEY = 'readback:v1'

export const app = createStore<AppState>(FIRST)

/** Brings back this tab's work after a refresh, and keeps saving it. Nothing outlives the tab. */
export function keepInThisTab() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (saved) app.set({ draft: saved.draft ?? '', session: saved.session ?? null, screen: saved.session ? 'result' : 'start' })
  } catch { /* storage is blocked or damaged: start fresh */ }
  return app.subscribe(() => {
    const { draft, session } = app.get()
    try { sessionStorage.setItem(KEY, JSON.stringify({ draft, session })) } catch {}
  })
}

let running: AbortController | null = null

export function openBrief(review: Review) {
  const { draft, guess } = app.get()
  app.set({ screen: 'result', session: newSession(draft, review, guess), ready: null, step: null })
}

export async function startReview() {
  if (running) return
  const message = app.get().draft
  const bad: InputError | null = checkMessage(message)
  if (bad) return app.set({ notice: bad })

  const mine = running = new AbortController()
  app.set({ screen: 'reading', notice: null, step: null, ready: null, guess: {} })
  try {
    const review = withOriginalWords(await requestReview(mask(message), step => app.set({ step }), mine.signal), message)
    if (review.scope === 'not_a_request') app.set({ screen: 'start', notice: 'not_a_request' })
    else if (Object.keys(app.get().guess).length) app.set({ ready: review })
    else openBrief(review)
  } catch (error) {
    if (!mine.signal.aborted) app.set({ screen: 'start', notice: error instanceof RequestError ? error.code : 'server' })
  } finally {
    if (running === mine) running = null
  }
}

export function stopReview() {
  running?.abort()
  running = null
  app.set({ screen: 'start', step: null, ready: null })
}

/** Simple rules, in the browser. Works without the server or a connection. */
export const backupMode = () => openBrief(withOriginalWords(rulesOnly(mask(app.get().draft)), app.get().draft))

export function openSample(sample: Sample) {
  app.set({ draft: sample.message, notice: null, guess: {} })
  if (sample.review) openBrief(sample.review)
  else void startReview()
}

export const newMessage = () => app.set({ ...FIRST })

export function edit(change: (s: Session) => Partial<Session>) {
  const { session } = app.get()
  if (session) app.set({ session: { ...session, ...change(session) } })
}

/** Sends the client's answer. Returns how many points it cleared, or null when it couldn't be read. */
export async function sendAnswer(reply: string): Promise<number | null> {
  const before = app.get().session!
  try {
    const response = await fetch('/api/reply', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reply: mask(reply), asked: view(before).questions.map(q => ({ id: q.id, text: mask(q.text) })) }),
    })
    if (!response.ok) return null
    const { points } = await response.json() as { points: Point[] }
    const session = app.get().session
    // The user may have opened another message meanwhile.
    if (!session || session.message !== before.message) return null
    const review = mergeReply(session.review, points)
    edit(() => ({ review, ...(points.length && { reply: null, round: session.round + 1 }) }))
    return view(app.get().session!).settled - view(session).settled
  } catch { return null }
}
