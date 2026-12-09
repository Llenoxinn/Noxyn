import { createContext, useContext } from 'react'

export interface ToastOptions {
  message: string
  /** Optional button, e.g. { label: 'Undo', onClick } . Clicking it dismisses the toast. */
  action?: { label: string; onClick: () => void }
  /** Auto-dismiss in ms. Default 6000. */
  duration?: number
  tone?: 'neutral' | 'danger'
}

export interface ToastEntry extends ToastOptions {
  id: number
}

export type ToastFn = (options: ToastOptions) => number

export const ToastContext = createContext<{ toast: ToastFn; dismiss: (id: number) => void } | null>(null)

/** Returns { toast, dismiss }. Call toast({ message, action }) from any component under ToastProvider. */
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
