import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { burn } from '../../lib/burn'
import { Sound } from '../../lib/sound'
import { Slip } from '../../nx/Slip'
import { SlipHostContext, ToastContext } from './toastContext'
import type { ToastEntry, ToastFn } from './toastContext'

/** How long the slip takes to slide back up (noxyn.css); its words stay until then. */
const LEAVE_MS = 300

/**
 * The prototype's slip: one message at a time, printed out from under the bar. A new one replaces the old.
 * It prints into the Shell's #toast; without a Shell (tests of one component) it makes its own.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [slip, setSlip] = useState<{ entry: ToastEntry; on: boolean } | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [own, setOwn] = useState<HTMLElement | null>(null)
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setSlip((s) => (s && s.entry.id === id ? { ...s, on: false } : s)), [])
  const toast = useCallback<ToastFn>((options) => {
    const id = nextId.current++
    setSlip({ entry: { ...options, id }, on: true })
    return id
  }, [])
  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  const el = host ?? own
  const entry = slip?.entry
  const on = slip?.on ?? false
  const id = entry?.id
  const ms = entry?.duration ?? (entry?.action ? 6000 : 3200)
  const fused = !!entry?.action

  useLayoutEffect(() => {
    if (!el || id === undefined || !on) return
    el.classList.remove('on')
    void el.offsetWidth // restart the printing
    el.classList.add('on')
    if (fused) return burn(el, ms, () => dismiss(id))
    const timer = window.setTimeout(() => dismiss(id), ms)
    return () => window.clearTimeout(timer)
  }, [el, id, on, ms, fused, dismiss])

  useEffect(() => {
    if (on || !el) return
    el.classList.remove('on')
    // Only a slip that is leaving: this timer can run before React cancels it, after a new one was printed.
    const timer = window.setTimeout(() => setSlip((s) => (s?.on ? s : null)), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [on, el])

  const content = entry && <PrintedSlip key={entry.id} entry={entry} onDismiss={dismiss} />

  return (
    <SlipHostContext.Provider value={setHost}>
      <ToastContext.Provider value={value}>
        {children}
        {host ? (
          createPortal(content, host)
        ) : entry ? (
          <div id="toast" role="status" ref={setOwn}>
            {content}
          </div>
        ) : null}
      </ToastContext.Provider>
    </SlipHostContext.Provider>
  )
}

function PrintedSlip({ entry, onDismiss }: { entry: ToastEntry; onDismiss: (id: number) => void }) {
  const bad = entry.tone === 'danger'
  const { action } = entry
  return (
    <Slip
      title={entry.message}
      sub={entry.sub}
      mark={entry.mark}
      bad={bad}
      role={bad ? 'alert' : undefined}
      action={action?.label}
      onAction={() => {
        // The button goes away with the slip: keep the keyboard on the page, not lost on <body>.
        document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true })
        action?.onClick()
        onDismiss(entry.id)
        Sound.play('undo')
      }}
    />
  )
}
