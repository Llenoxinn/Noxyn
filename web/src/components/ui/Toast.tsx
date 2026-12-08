import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface ToastOptions {
  message: string
  /** Optional button, e.g. { label: 'Undo', onClick } . Clicking it dismisses the toast. */
  action?: { label: string; onClick: () => void }
  /** Auto-dismiss in ms. Default 6000. */
  duration?: number
  tone?: 'neutral' | 'danger'
}

interface ToastEntry extends ToastOptions {
  id: number
}

type ToastFn = (options: ToastOptions) => number

const ToastContext = createContext<{ toast: ToastFn; dismiss: (id: number) => void } | null>(null)

/** Returns { toast, dismiss }. Call toast({ message, action }) from any component under ToastProvider. */
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const toast = useCallback<ToastFn>((options) => {
    const id = nextId.current++
    setToasts((list) => [...list, { ...options, id }])
    return id
  }, [])

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="ui-toasts" role="region" aria-label="Notifications">
          {toasts.map((t) => (
            <ToastItem key={t.id} entry={t} onDismiss={dismiss} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

function ToastItem({ entry, onDismiss }: { entry: ToastEntry; onDismiss: (id: number) => void }) {
  const { id, duration = 6000 } = entry
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(id), duration)
    return () => window.clearTimeout(timer)
  }, [id, duration, onDismiss])

  return (
    <div className={`ui-toast ui-toast--${entry.tone ?? 'neutral'}`} role={entry.tone === 'danger' ? 'alert' : 'status'}>
      <span className="ui-toast__msg">{entry.message}</span>
      {entry.action && (
        <button
          type="button"
          className="ui-toast__action"
          onClick={() => {
            entry.action!.onClick()
            onDismiss(id)
          }}
        >
          {entry.action.label}
        </button>
      )}
    </div>
  )
}
