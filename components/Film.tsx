'use client'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import still from '@/public/film/start.jpg'

/**
 * The start-screen film. The still shows at once. The video is fetched only after the page has loaded,
 * plays the markers dropping in once, then loops. Visitors who prefer less motion or save data keep the still.
 */
export function Film() {
  const [play, setPlay] = useState(false)
  const [looping, setLooping] = useState(false)
  const loop = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (calm || saving) return
    const begin = () => setPlay(true)
    if (document.readyState === 'complete') { const t = setTimeout(begin, 200); return () => clearTimeout(t) }
    addEventListener('load', begin, { once: true })
    return () => removeEventListener('load', begin)
  }, [])

  return (
    <div className="start-film">
      <Image
        src={still} fill preload sizes="(max-width: 899px) 160vw, 100vw" placeholder="blur"
        alt="A wet street at night behind police tape that says “Nobody said this”. A phone on the road shows the message “I need a website or online store”, with numbered evidence markers behind it."
      />
      {play && (
        <>
          <video
            className={looping ? 'on' : ''} ref={loop} src="/film/loop.mp4" muted loop playsInline preload="auto" aria-hidden tabIndex={-1}
          />
          {!looping && (
            <video
              className="on" src="/film/drop.mp4" muted autoPlay playsInline preload="auto" aria-hidden tabIndex={-1}
              onEnded={() => { loop.current?.play().then(() => setLooping(true)).catch(() => {}) }}
            />
          )}
        </>
      )}
    </div>
  )
}
