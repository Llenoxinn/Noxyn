import { useEffect, useRef } from 'react'
import { timeWheel } from './wheel'

interface TimeWheelProps {
  /** "HH:mm". */
  value: string
  onChange: (value: string) => void
  /** Minute step. */
  step?: number
}

/** The prototype's time wheel. Its faded rows are the one allowed contrast exception. */
export function TimeWheel({ value, onChange, step = 5 }: TimeWheelProps) {
  const root = useRef<HTMLDivElement>(null)
  const wheel = useRef<ReturnType<typeof timeWheel> | null>(null)
  const latest = useRef({ value, onChange })
  useEffect(() => {
    latest.current = { value, onChange }
    wheel.current?.set(value)
  }, [value, onChange])
  useEffect(() => {
    const w = timeWheel(root.current!, latest.current.value, (v) => latest.current.onChange(v), step)
    wheel.current = w
    return w.stop
  }, [step])
  return <div ref={root} className="wheel" />
}
