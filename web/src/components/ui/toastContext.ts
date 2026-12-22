import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export interface ToastOptions {
  message: string
  /** A second line under the message. */
  sub?: string
  /** Drawn instead of the tick, e.g. a course mark. */
  mark?: ReactNode
  /** Optional button, e.g. { label: 'Undo', onClick } . Clicking it dismisses the message. */
  action?: { label: string; onClick: () => void }
  /** Auto-dismiss in ms. Default 6000 with an action, 3200 without. */
  duration?: number
  tone?: 'neutral' | 'danger'
}

export interface ToastEntry extends ToastOptions {
  id: number
}

export type ToastFn = (options: ToastOptions) => number

export const ToastContext = createContext<{ toast: ToastFn; dismiss: (id: number) => void } | null>(null)

/** How the Shell tells the provider where messages are printed (the #toast element in the bar). */
export const SlipHostContext = createContext<(host: HTMLElement | null) => void>(() => {})

/** The place messages print from. The Shell puts it inside the bar. */
export function useSlipHost() {
  return useContext(SlipHostContext)
}

/** Returns { toast, dismiss }. Call toast({ message, action }) from any component under ToastProvider. */
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
