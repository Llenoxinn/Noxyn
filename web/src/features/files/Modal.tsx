import { useEffect, useRef } from 'react'
import type { FormEvent, ReactNode } from 'react'

/** The prototype's own dialog (noxyn.css): a form in a native <dialog>, closed by Escape or a click outside. */
export function Modal({ label, onClose, onSubmit, children }: { label: string; onClose: () => void; onSubmit: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current!
    const before = document.activeElement as HTMLElement | null
    // showModal is missing in jsdom.
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => before?.focus?.()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
    >
      <form
        id="nt"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        {children}
      </form>
    </dialog>
  )
}
