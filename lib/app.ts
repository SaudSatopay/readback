import { withOffers } from './also-ask'
import { checkMessage, type InputError } from './limits'
import { mask } from './mask'
import { requestReview, RequestError, withOriginalWords, withReplyWords, type RequestCode } from './request'
import type { Step } from './review'
import { rulesOnly } from './rules-only'
import type { Sample } from './samples'
import { putBack } from './merge'
import { afterReply, newSession, upgrade, view, type Row, type Session } from './session'
import { createStore } from './store'
import type { Point, Review, Span } from './types'
import type { Outcome } from './words'

export type Notice = RequestCode | 'not_a_request'

interface AppState {
  screen: 'start' | 'reading' | 'result'
  draft: string
  notice: Notice | null
  step: Step | null
  /** A finished review that waits while the user is guessing. */
  ready: Review | null
  guess: Session['guess']
  /** The user opened the guessing game, so the brief waits for them. */
  guessing: boolean
  session: Session | null
  /** The brief that "New message" put aside, so that one wrong click loses nothing. */
  last: Session | null
}

const FIRST: AppState = { screen: 'start', draft: '', notice: null, step: null, ready: null, guess: {}, guessing: false, session: null, last: null }
const KEY = 'readback:v1'

export const app = createStore<AppState>(FIRST)

/** Brings back this tab's work after a refresh, and keeps saving it. Nothing outlives the tab. */
export function keepInThisTab() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    // Anything typed before the page was ready is newer than the saved draft.
    const typed = document.querySelector<HTMLTextAreaElement>('#message')?.value
    if (typed) app.set({ draft: typed })
    else if (saved) app.set({ draft: saved.draft ?? '', session: saved.session ? upgrade(saved.session) : null, last: saved.last ? upgrade(saved.last) : null, screen: saved.session ? 'result' : 'start' })
  } catch { /* storage is blocked or damaged: start fresh */ }
  const forget = app.subscribe(() => {
    const { draft, session, last } = app.get()
    try { sessionStorage.setItem(KEY, JSON.stringify({ draft, session, last })) } catch {}
  })
  // On a slow computer the box takes text a moment before React listens to it, and React would then draw the older draft over it.
  const typing = (e: Event) => {
    const box = e.target
    if (box instanceof HTMLTextAreaElement && box.id === 'message' && box.value !== app.get().draft) app.set({ draft: box.value, notice: null })
  }
  document.addEventListener('input', typing, true)
  return () => { forget(); document.removeEventListener('input', typing, true) }
}

let running: AbortController | null = null

export function openBrief(review: Review, kept: Partial<Session> = {}) {
  const { draft, guess } = app.get()
  app.set({ screen: 'result', session: { ...newSession(draft, { ...review }, guess), ...kept }, ready: null, step: null, notice: null }, 'open')
}

/** What the user did with a brief, carried over when the AI reads the same message again. */
const work = ({ edits, tasks, skipped, pinned, reply, style, guess }: Session): Partial<Session> => ({ edits, tasks, skipped, pinned, reply, style, guess })

/** `retry` keeps the current brief and its edits. `anyway` reads a text that did not look like a request. */
export async function startReview({ retry = false, anyway = false } = {}) {
  if (running) return
  const before = retry ? app.get().session : null
  // Reading the first message again would throw away what the client answered since.
  if (before && before.round > 1) return
  const message = before?.message ?? app.get().draft
  const bad: InputError | null = checkMessage(message)
  if (bad) return app.set({ notice: bad })

  const mine = running = new AbortController()
  app.set({ screen: 'reading', draft: message, notice: null, step: null, ready: null, guess: {}, guessing: false }, 'read')
  try {
    const review = withOriginalWords(await requestReview(mask(message), step => app.set({ step }), mine.signal, anyway), message)
    if (before && review.mode === 'rules') back(before, 'server')
    else if (before) openBrief(withOffers(review, before), work(before))
    else if (review.scope === 'not_a_request') app.set({ screen: 'start', notice: 'not_a_request' }, 'back')
    else if (app.get().guessing) app.set({ ready: review })
    else openBrief(review)
  } catch (error) {
    const notice = error instanceof RequestError ? error.code : 'server'
    if (mine.signal.aborted) return
    if (before) back(before, notice)
    else app.set({ screen: 'start', notice }, 'back')
  } finally {
    if (running === mine) running = null
  }
}

/** The retry failed, so the brief the user already had comes back untouched. */
const back = (session: Session, notice: Notice) => app.set({ screen: 'result', session, notice, step: null, ready: null }, 'open')

export function stopReview() {
  running?.abort()
  running = null
  app.set({ screen: app.get().session ? 'result' : 'start', step: null, ready: null }, 'back')
}

/** Simple rules, in the browser. Works without the server or a connection. */
export function backupMode() {
  const { draft } = app.get()
  const review = withOriginalWords(rulesOnly(mask(draft)), draft)
  if (review.scope === 'not_a_request') app.set({ notice: 'not_a_request' })
  else openBrief(review)
}

export function openSample(sample: Sample) {
  app.set({ draft: sample.message, notice: null, guess: {}, session: null })
  if (sample.review) openBrief(sample.review)
  else void startReview()
}

export const newMessage = () => app.set({ ...FIRST, last: app.get().session }, 'back')
/** Opens the brief that "New message" put aside, exactly as it was. */
export function lastBrief() {
  const { last } = app.get()
  if (last) app.set({ screen: 'result', draft: last.message, session: last, last: null, notice: null }, 'open')
}

export function edit(change: (s: Session) => Partial<Session>) {
  const { session } = app.get()
  if (session) app.set({ session: { ...session, ...change(session) } })
}

/** Brings back what the client had settled before their last change. */
export const undoChange = (id: string) => edit(s => ({ review: putBack(s.review, id, s.round) }))

/** Sends the client's answer. Returns what it did to the brief, or null when it couldn't be read. */
export async function sendAnswer(pasted: string): Promise<Outcome | null> {
  // Every place in the answer is counted from its first character, on the server and here.
  const before = app.get().session!, reply = pasted.trim()
  try {
    const now = view(before)
    const details = now.rows.filter(r => r.point?.kind === 'stated').sort((a, b) => Number(a.state === 'confirmed') - Number(b.state === 'confirmed'))
    const extra = details.slice(0, 16).map(r => ({ id: r.id, title: mask(r.title).slice(0, 200), question: mask(r.question ?? '').slice(0, 600), ...(r.state === 'confirmed' && { words: mask(r.value).slice(0, 600) }) }))
    const settled = now.rows.filter(r => r.point?.kind === 'decision' && r.state === 'confirmed').map(r => ({ id: r.id, words: mask(r.value).slice(0, 600) }))
    const response = await fetch('/api/reply', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reply: mask(reply), sent: mask(before.sent ?? now.reply).slice(0, 6000), extra, settled }),
    })
    if (!response.ok) return null
    const { points, unused = [] } = await response.json() as { points: Point[]; unused?: Span[] }
    const session = app.get().session
    // The user may have opened another message meanwhile, or a newer answer may already be in.
    if (!session || session.review !== before.review || session.round !== before.round) return null
    const old = new Map(view(session).rows.map(r => [r.id, r]))
    edit(s => afterReply(s, withReplyWords(points, reply)))
    const rows = view(app.get().session!).rows
    const count = (is: (r: Row, was?: Row) => boolean) => rows.filter(r => is(r, old.get(r.id))).length
    return {
      settled: count((r, was) => r.state === 'confirmed' && !!was && was.state !== 'confirmed'),
      updated: count((r, was) => r.updated && r.point !== was?.point && was?.state === 'confirmed' && !r.maybe),
      reopened: count((r, was) => r.state !== 'confirmed' && was?.state === 'confirmed'),
      added: count((_r, was) => !was),
      maybe: count((r, was) => !!r.maybe && r.maybe !== was?.maybe),
      unused: unused.map(u => reply.slice(u.start, u.end).trim()).filter(Boolean),
    }
  } catch { return null }
}
