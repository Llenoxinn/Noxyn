import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

/** The prototype's dialog. Mount it to open it; closing it gives the focus back. */
export function SettingsDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current!
    const before = document.activeElement as HTMLElement | null
    // showModal is missing in jsdom.
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      // close() first: while a modal dialog is open the page behind it cannot take the focus.
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
      before?.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="setdlg"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      <header className="sec">
        <h2>{title}</h2>
        <span />
        <button type="button" className="ib" aria-label="Close" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  )
}
