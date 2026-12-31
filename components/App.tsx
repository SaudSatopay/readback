'use client'
import { useLayoutEffect, useRef } from 'react'
import { Reading } from './Reading'
import { Result } from './Result'
import { Start } from './Start'
import { AppState, useApp } from './state'

function Screen() {
  const { screen, session, move } = useApp()
  const last = useRef(screen)
  useLayoutEffect(() => {
    if (last.current !== screen) window.scrollTo(0, 0)
    last.current = screen
  }, [screen])

  if (screen === 'reading') return <Reading />
  if (screen === 'result' && session) return <Result session={session} landing={move === 'open'} />
  return <Start />
}

export const App = () => <AppState><Screen /></AppState>
