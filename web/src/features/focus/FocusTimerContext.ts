import { createContext, useContext } from 'react'
import type { TimerConfig, TimerState } from './timerMachine'

export interface FocusTimerValue {
  state: TimerState
  /** Milliseconds left in the current block (0 when idle). Re-renders about 4 times a second while running. */
  remainingMs: number
  start: (config: TimerConfig) => void
  pause: () => void
  resume: () => void
  addMinutes: (minutes?: number) => void
  skip: () => void
  stop: () => void
  discard: () => void
  soundOn: boolean
  setSoundOn: (on: boolean) => void
}

export const FocusTimerContext = createContext<FocusTimerValue | null>(null)

export function useFocusTimer(): FocusTimerValue {
  const ctx = useContext(FocusTimerContext)
  if (!ctx) throw new Error('useFocusTimer must be used inside <FocusTimerProvider>')
  return ctx
}
