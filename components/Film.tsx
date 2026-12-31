'use client'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import road from '@/public/film/road.jpg'
import scene from '@/public/film/start.jpg'

/**
 * The start-screen film. The empty road shows at once. After the page has loaded, the markers drop in and
 * the police lights loop. Visitors who prefer less motion, or save data, get the full scene as a still.
 */
export function Film() {
  const [mode, setMode] = useState<'waiting' | 'film' | 'still'>('waiting')
  const [showing, setShowing] = useState<'drop' | 'loop' | null>(null)
  const loop = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    const begin = () => setMode(calm || saving ? 'still' : 'film')
    if (calm || saving || document.readyState === 'complete') { const t = setTimeout(begin, 0); return () => clearTimeout(t) }
    addEventListener('load', begin, { once: true })
    return () => removeEventListener('load', begin)
  }, [])

  const still = () => setMode('still')
  const startLoop = () => loop.current?.play().then(() => setShowing('loop'), still)

  return (
    <div className="start-film">
      <Image
        key={mode === 'still' ? 'still' : 'road'} src={mode === 'still' ? scene : road} fill preload={mode !== 'still'} sizes="(max-width: 899px) 160vw, 100vw" placeholder="blur"
        alt="A wet street at night behind police tape that says “Nobody said this”. A phone on the road shows the message “I need a website or online store”, and numbered evidence markers stand around it."
      />
      {mode === 'film' && (
        <>
          <video className={showing === 'loop' ? 'on' : ''} ref={loop} src="/film/loop.mp4" muted loop playsInline preload="auto" aria-hidden tabIndex={-1} />
          {showing !== 'loop' && (
            <video
              className={showing ? 'on' : ''} src="/film/drop.mp4" muted autoPlay playsInline preload="auto" aria-hidden tabIndex={-1}
              onPlaying={() => setShowing('drop')} onEnded={startLoop} onError={still}
            />
          )}
        </>
      )}
    </div>
  )
}
