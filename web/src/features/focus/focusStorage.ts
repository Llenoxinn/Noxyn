import { IDLE, parseTimerState } from './timerMachine'
import type { TimerState } from './timerMachine'

export const TIMER_KEY = 'noxyn.focus.timer'
export const SOUND_KEY = 'noxyn.focus.sound'

/** The raw stored string, or null when empty or storage is unavailable (private mode, blocked). */
export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // storage unavailable: the timer still works for this tab, it just will not survive a reload
  }
}

export function loadTimerState(): TimerState {
  const raw = readRaw(TIMER_KEY)
  if (!raw) return IDLE
  try {
    return parseTimerState(JSON.parse(raw))
  } catch {
    return IDLE
  }
}

export function saveTimerState(state: TimerState) {
  write(TIMER_KEY, state.phase === 'idle' ? null : JSON.stringify(state))
}

export function loadSound(): boolean {
  return readRaw(SOUND_KEY) === '1'
}

export function saveSound(on: boolean) {
  write(SOUND_KEY, on ? '1' : null)
}
