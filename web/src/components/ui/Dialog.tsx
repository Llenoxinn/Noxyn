import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { IconButton } from './Button'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  /** Right-aligned action row (buttons). */
  footer?: ReactNode
  /** 'center' modal, or 'side' (right-hand sheet; bottom sheet under 768px). */
  placement?: 'center' | 'side'
  /** Element to focus on open. Defaults to the first focusable inside. */
  initialFocusRef?: React.RefObject<HTMLElement | null>
}

/**
 * Modal dialog: traps Tab focus, closes on Esc and backdrop click,
 * and restores focus to the previously focused element on close.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  placement = 'center',
  initialFocusRef,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const target =
      initialFocusRef?.current ??
      panel?.querySelector<HTMLElement>('[data-autofocus], input, select, textarea') ??
      panel?.querySelector<HTMLElement>(FOCUSABLE) ??
      panel
    target?.focus()
    return () => previous?.focus?.()
    // initialFocusRef is read once on open
  }, [open])

  if (!open) return null

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    if (items.length === 0) {
      event.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    <div className={`ui-overlay ui-overlay--${placement}`} onKeyDown={onKeyDown}>
      <div className="ui-overlay__scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="ui-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <header className="ui-panel__header">
          <h2 id={titleId}>{title}</h2>
          <IconButton label="Close" icon={<X size={18} />} onClick={onClose} />
        </header>
        {description && <p className="ui-panel__desc" id={descId}>{description}</p>}
        <div className="ui-panel__body">{children}</div>
        {footer && <footer className="ui-panel__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}

export type SheetProps = Omit<DialogProps, 'placement'>

/** Side sheet on wide screens, bottom sheet under 768px. Same behaviour as Dialog. */
export function Sheet(props: SheetProps) {
  return <Dialog {...props} placement="side" />
}
