'use client'
import { useEffect, useState, type ReactNode } from 'react'

/** Unfolds its content, and folds it away before removing it. */
export function Fold({ open, children }: { open: boolean; children: () => ReactNode }) {
  const [there, setThere] = useState(open)
  if (open && !there) setThere(true)
  useEffect(() => {
    if (open) return
    const t = setTimeout(() => setThere(false), 260)
    return () => clearTimeout(t)
  }, [open])
  return there && <div className={`fold${open ? '' : ' shut'}`} inert={!open}><div>{children()}</div></div>
}
