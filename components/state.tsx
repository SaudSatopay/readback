'use client'
import { addTransitionType, createContext, startTransition, useContext, useEffect, useState, type ReactNode } from 'react'
import { app, keepInThisTab } from '@/lib/app'
import type { Move } from '@/lib/store'

type State = ReturnType<typeof app.get> & { move?: Move }
const Context = createContext<State>(app.first)

/** Everything the screens show. */
export const useApp = () => useContext(Context)

/** Feeds the store to the screens. Changes that carry a move run as one animated transition. */
export function AppState({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(app.get)
  useEffect(() => {
    const stop = app.subscribe(move => {
      // Read the store now. Reading it later could show the next screen early, before its move starts.
      const now = app.get()
      if (!move) return setState(old => ({ ...now, move: old.move }))
      startTransition(() => { addTransitionType(move); setState({ ...now, move }) })
    })
    const forget = keepInThisTab()
    return () => { stop(); forget() }
  }, [])
  return <Context value={state}>{children}</Context>
}
