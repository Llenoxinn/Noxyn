import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { burn } from '../lib/burn'

export const FUSE_MS = 5000

/**
 * An action you can take back until the fuse burns out: light() starts it on `el`, snuff() takes it back.
 * If the element leaves the page while burning, the action still happens, as it does in the prototype.
 */
export function useFuse(el: RefObject<HTMLElement | null>, onEnd: () => void, ms = FUSE_MS) {
  const [lit, setLit] = useState(false)
  const pending = useRef(false)
  const end = useRef(onEnd)
  useEffect(() => {
    end.current = onEnd
  })

  const finish = useCallback(() => {
    pending.current = false
    setLit(false)
    end.current()
  }, [])

  // After the render, so React has finished changing the element before the fuse is added to it.
  useLayoutEffect(() => {
    if (lit && el.current) return burn(el.current, ms, finish)
  }, [lit, el, ms, finish])

  useEffect(
    () => () => {
      if (!pending.current) return
      pending.current = false
      end.current()
    },
    [],
  )

  const light = useCallback(() => {
    pending.current = true
    setLit(true)
  }, [])
  const snuff = useCallback(() => {
    pending.current = false
    setLit(false)
  }, [])
  return { lit, light, snuff }
}
