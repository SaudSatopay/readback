'use client'
import { useEffect, useRef, type ReactNode } from 'react'

const TOP = 96

/** A side column that stays in view. When it is taller than the window, it scrolls to its end first and stays there. */
export function Stay({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current!
    const place = () => { el.style.top = `${Math.min(TOP, innerHeight - el.offsetHeight - 16)}px` }
    const watch = new ResizeObserver(place)
    watch.observe(el)
    addEventListener('resize', place)
    return () => { watch.disconnect(); removeEventListener('resize', place) }
  }, [])
  return <div ref={box} className="stay">{children}</div>
}
