import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { beep } from './beep'
import { FocusTimerContext } from './FocusTimerContext'
import type { FocusTimerValue } from './FocusTimerContext'
import { useCreateFocusSession } from './focusApi'
import { formatClock } from './focusLib'
import { TIMER_KEY, loadSound, loadTimerState, readRaw, saveSound, saveTimerState } from './focusStorage'
import { addMinutes, discard, parseTimerState, pause, remainingMs, resume, skip, start, stop, tick } from './timerMachine'
import type { SessionRecord, TimerConfig, TimerState, Transition } from './timerMachine'

const canon = (value: unknown) => JSON.stringify(parseTimerState(value))

/**
 * Owns the one focus timer for the whole app. The truth is the end timestamp in localStorage, so a
 * reload (or a second tab) shows the exact same time. When a block finishes, the session is POSTed.
 */
export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const create = useCreateFocusSession()
  const { toast } = useToast()
  const [state, setState] = useState<TimerState>(loadTimerState)
  const [now, setNow] = useState(() => Date.now())
  const [soundOn, setSoundState] = useState(loadSound)
  const stateRef = useRef(state)
  const side = useRef<{ soundOn: boolean; post: (record: SessionRecord) => void }>({ soundOn, post: () => {} })
  useEffect(() => {
    side.current = {
      soundOn,
      post: (record) =>
        create.mutate(record, { onError: () => toast({ message: 'Could not save the focus session.', tone: 'danger' }) }),
    }
  })

  const commit = useCallback((next: TimerState) => {
    stateRef.current = next
    setState(next)
    setNow(Date.now())
    saveTimerState(next)
  }, [])

  /** Apply a transition. A finished session is posted once even with two tabs open: whoever sees the stored state change first wins. */
  const apply = useCallback(
    (t: Transition, audible: boolean) => {
      if (t.record) {
        const raw = readRaw(TIMER_KEY)
        if (raw !== null) {
          let stored: unknown = null
          try {
            stored = JSON.parse(raw)
          } catch {
            // treated as different below
          }
          if (canon(stored) !== canon(stateRef.current)) {
            const adopted = loadTimerState()
            stateRef.current = adopted
            setState(adopted)
            return
          }
        }
        side.current.post(t.record)
      }
      commit(t.state)
      // One sound per block end: the Focus page's beep, or else the bell from Settings.
      if (audible) {
        if (side.current.soundOn) beep()
        else Sound.play('bell', 'timer')
      }
    },
    [commit],
  )

  const active = state.phase === 'running' || state.phase === 'break'
  useEffect(() => {
    const run = () => {
      const n = Date.now()
      setNow(n)
      const t = tick(stateRef.current, n)
      if (t.state !== stateRef.current) apply(t, true)
    }
    run() // catches up a block that ended while the page was closed
    if (!active) return
    const id = setInterval(run, 250)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', run)
    }
  }, [active, apply])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TIMER_KEY && event.key !== null) return
      const next = loadTimerState()
      stateRef.current = next
      setState(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const remaining = remainingMs(state, now)

  // Tab title countdown while a block runs.
  const originalTitle = useRef<string | null>(null)
  const clock = formatClock(remaining)
  useEffect(() => {
    if (active) {
      originalTitle.current ??= document.title
      document.title = `${clock} · ${state.phase === 'break' ? 'Break' : 'Focus'}`
    } else if (originalTitle.current !== null) {
      document.title = originalTitle.current
      originalTitle.current = null
    }
  }, [active, clock, state.phase])
  useEffect(
    () => () => {
      if (originalTitle.current !== null) document.title = originalTitle.current
    },
    [],
  )

  // Actions never change identity, so command lists built from them are not re-registered every tick.
  const actions = useMemo(
    () => ({
      start: (config: TimerConfig) => {
        if (stateRef.current.phase === 'running' || stateRef.current.phase === 'paused') return
        const { focusMin, breakMin, courseCode, taskId } = config
        commit(start({ focusMin, breakMin, courseCode, taskId }, Date.now()))
      },
      pause: () => commit(pause(stateRef.current, Date.now())),
      resume: () => commit(resume(stateRef.current, Date.now())),
      addMinutes: (minutes = 5) => commit(addMinutes(stateRef.current, minutes)),
      skip: () => apply(skip(stateRef.current, Date.now()), false),
      stop: () => apply(stop(stateRef.current, Date.now()), false),
      discard: () => apply(discard(stateRef.current), false),
      setSoundOn: (on: boolean) => {
        setSoundState(on)
        saveSound(on)
      },
    }),
    [commit, apply],
  )

  const value = useMemo<FocusTimerValue>(
    () => ({ state, remainingMs: remaining, soundOn, ...actions }),
    [state, remaining, soundOn, actions],
  )

  return <FocusTimerContext.Provider value={value}>{children}</FocusTimerContext.Provider>
}
