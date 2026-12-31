'use client'
import { useEffect, useRef, useState } from 'react'

/** Copies text. When the browser refuses, it shows the text already selected. */
export function CopyButton({ text, label, className = '', onCopy }: { text: string; label: string; className?: string; onCopy?: () => void }) {
  const [copied, setCopied] = useState(false)
  const [byHand, setByHand] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 4000)
    return () => clearTimeout(t)
  }, [copied])
  useEffect(() => {
    if (!byHand) return
    dialog.current?.showModal()
    field.current?.focus()
    field.current?.select()
  }, [byHand])

  const copy = async () => {
    onCopy?.()
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setByHand(true) }
  }
  return (
    <>
      <button type="button" className={`button ${className}`} onClick={copy}>{copied ? 'Copied' : label}</button>
      {byHand && (
        <dialog ref={dialog} className="by-hand" onClose={() => setByHand(false)} aria-label="Copy by hand">
          <p>Your browser blocked copying. The text is selected, so press Ctrl+C, or hold and tap Copy on a phone.</p>
          <textarea ref={field} readOnly value={text} aria-label="Text to copy" />
          <button type="button" className="button" onClick={() => dialog.current?.close()}>Close</button>
        </dialog>
      )}
    </>
  )
}
