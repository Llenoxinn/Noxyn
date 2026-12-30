import { useEffect, useRef } from 'react'

interface Keys {
  /** Space. Left out where there is nothing to turn over. */
  onShow?: () => void
  /** 1 and 2. Left out until the answer is on screen. */
  onGrade?: (good: boolean) => void
}

/** The review keyboard: Space turns the card, 1 = Again, 2 = Got it. Never while typing or in a dialog. */
export function useReviewKeys(keys: Keys) {
  const latest = useRef(keys)
  useEffect(() => {
    latest.current = keys
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.isContentEditable || target?.matches('input,textarea,select,[role=radio]')) return
      if (document.querySelector('dialog[open],[role="dialog"]')) return
      const { onShow, onGrade } = latest.current
      // A focused button or link keeps its own Space.
      if (event.key === ' ' && onShow && !target?.closest('button,a')) {
        event.preventDefault()
        onShow()
      } else if (onGrade && (event.key === '1' || event.key === '2')) {
        event.preventDefault()
        onGrade(event.key === '2')
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}
