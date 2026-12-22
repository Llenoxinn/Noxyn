import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useOutlet } from 'react-router'
import { calm } from '../lib/calm'

/**
 * The page on screen. On a route change the old one is held until the browser has taken its picture, so the
 * two can cross-fade, like the prototype's render(). Without view transitions, or with reduced motion, the new
 * page shows at once.
 */
export function usePageTransition(): { pathname: string; page: ReactNode } {
  const { pathname } = useLocation()
  const page = useOutlet()
  const [shown, setShown] = useState({ pathname, page })
  const animate = typeof document.startViewTransition === 'function' && !calm()
  const asked = useRef(pathname)

  useEffect(() => {
    if (!animate || asked.current === pathname) return
    asked.current = pathname
    const transition = document.startViewTransition(() => flushSync(() => setShown({ pathname, page })))
    // A quicker second click skips this one; that is not an error.
    transition?.ready?.catch(() => {})
  }, [animate, pathname, page])

  return animate && shown.pathname !== pathname ? shown : { pathname, page }
}
