'use client'
import { useEffect } from 'react'
import { app, keepInThisTab } from '@/lib/app'
import { Reading } from './Reading'
import { Result } from './Result'
import { Start } from './Start'

export function App() {
  const { screen, session } = app.use()
  useEffect(() => keepInThisTab(), [])
  useEffect(() => { if (screen !== 'start') window.scrollTo(0, 0) }, [screen])

  if (screen === 'reading') return <Reading />
  if (screen === 'result' && session) return <Result session={session} />
  return <Start />
}
