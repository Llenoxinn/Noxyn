import { useEffect, useState } from 'react'

/** The current time, renewed at the start of every minute. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    const tick = () => {
      timer = window.setTimeout(() => {
        setNow(new Date())
        tick()
      }, 60_000 - (Date.now() % 60_000))
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [])
  return now
}
