import { useEffect, useRef } from 'react'

/** Removing the focused element drops keyboard focus on the page body. Puts it on `target` then, and only then. */
export function focusIfLost(target: HTMLElement | null) {
  if (!document.activeElement || document.activeElement === document.body) target?.focus()
}

/** For a list's heading (give it tabIndex -1): it takes focus when a removed row took the focused button with it. */
export function useFocusAfterRemoval(count: number) {
  const heading = useRef<HTMLHeadingElement>(null)
  const before = useRef(count)
  useEffect(() => {
    if (count < before.current) focusIfLost(heading.current)
    before.current = count
  }, [count])
  return heading
}
