/**
 * Pure focus-timer state machine. Every transition takes `now` (epoch ms) as an argument and the
 * running states store an end timestamp, so a reload or a second tab computes the exact same time.
 */

export interface TimerConfig {
  focusMin: number
  breakMin: number
  courseCode: string | null
  taskId: number | null
}

/** Body of POST /api/focus. */
export interface SessionRecord {
  courseCode: string | null
  taskId: number | null
  startedAt: string
  endedAt: string
  plannedMinutes: number
  completed: boolean
}

export type TimerState =
  | { phase: 'idle' }
  | { phase: 'running'; config: TimerConfig; startedAt: number; endsAt: number }
  | { phase: 'paused'; config: TimerConfig; startedAt: number; remainingMs: number }
  | { phase: 'break'; config: TimerConfig; endsAt: number }

export interface Transition {
  state: TimerState
  record: SessionRecord | null
}

export const IDLE: TimerState = { phase: 'idle' }
const MIN = 60_000
/** Sessions shorter than this are noise (a mis-click), so they are not saved. */
const MIN_RECORD_MS = 1000

export function start(config: TimerConfig, now: number): TimerState {
  return { phase: 'running', config, startedAt: now, endsAt: now + config.focusMin * MIN }
}

export function remainingMs(state: TimerState, now: number): number {
  switch (state.phase) {
    case 'running':
    case 'break':
      return Math.max(0, state.endsAt - now)
    case 'paused':
      return state.remainingMs
    default:
      return 0
  }
}

export function pause(state: TimerState, now: number): TimerState {
  if (state.phase !== 'running') return state
  return { phase: 'paused', config: state.config, startedAt: state.startedAt, remainingMs: remainingMs(state, now) }
}

export function resume(state: TimerState, now: number): TimerState {
  if (state.phase !== 'paused') return state
  return { phase: 'running', config: state.config, startedAt: state.startedAt, endsAt: now + state.remainingMs }
}

/** Active (non-paused) focus time so far. */
function elapsedMs(state: TimerState, now: number): number {
  if (state.phase !== 'running' && state.phase !== 'paused') return 0
  return Math.max(0, state.config.focusMin * MIN - remainingMs(state, now))
}

function record(state: TimerState, activeMs: number, completed: boolean): SessionRecord | null {
  if ((state.phase !== 'running' && state.phase !== 'paused') || activeMs < MIN_RECORD_MS) return null
  // endedAt = startedAt + active time, so pauses never inflate the logged minutes.
  return {
    courseCode: state.config.courseCode,
    taskId: state.config.taskId,
    startedAt: new Date(state.startedAt).toISOString(),
    endedAt: new Date(state.startedAt + activeMs).toISOString(),
    plannedMinutes: state.config.focusMin,
    completed,
  }
}

function afterFocus(config: TimerConfig, at: number): TimerState {
  return config.breakMin > 0 ? { phase: 'break', config, endsAt: at + config.breakMin * MIN } : IDLE
}

/** Advance time: finishes a focus block (and records it) or a break once its end has passed. */
export function tick(state: TimerState, now: number): Transition {
  if (state.phase === 'running' && now >= state.endsAt) {
    return {
      state: afterFocus(state.config, state.endsAt),
      record: record(state, state.config.focusMin * MIN, true),
    }
  }
  if (state.phase === 'break' && now >= state.endsAt) return { state: IDLE, record: null }
  return { state, record: null }
}

/** Stop everything. Time already focused is saved as an incomplete session. */
export function stop(state: TimerState, now: number): Transition {
  return { state: IDLE, record: record(state, elapsedMs(state, now), false) }
}

/** Skip the current block: focus ends early into the break, a break ends into idle. */
export function skip(state: TimerState, now: number): Transition {
  if (state.phase === 'break') return { state: IDLE, record: null }
  if (state.phase === 'idle') return { state, record: null }
  return { state: afterFocus(state.config, now), record: record(state, elapsedMs(state, now), false) }
}

/** Add minutes to an active or paused focus block. */
export function addMinutes(state: TimerState, minutes: number): TimerState {
  if (!Number.isFinite(minutes) || minutes === 0) return state
  if (state.phase === 'running') {
    const focusMin = Math.max(1, state.config.focusMin + minutes)
    return { ...state, config: { ...state.config, focusMin }, endsAt: state.endsAt + minutes * MIN }
  }
  if (state.phase === 'paused') {
    const focusMin = Math.max(1, state.config.focusMin + minutes)
    return { ...state, config: { ...state.config, focusMin }, remainingMs: Math.max(0, state.remainingMs + minutes * MIN) }
  }
  return state
}

/** Throw away the current block without saving a session record. */
export function discard(_state: TimerState): Transition {
  return { state: IDLE, record: null }
}

// ---- persistence ----

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function parseConfig(v: unknown): TimerConfig | null {
  if (typeof v !== 'object' || v === null) return null
  const c = v as Record<string, unknown>
  if (!isNum(c.focusMin) || c.focusMin < 1 || !isNum(c.breakMin) || c.breakMin < 0) return null
  if (c.courseCode !== null && typeof c.courseCode !== 'string') return null
  if (c.taskId !== null && !isNum(c.taskId)) return null
  return { focusMin: c.focusMin, breakMin: c.breakMin, courseCode: c.courseCode, taskId: c.taskId }
}

/** Validates untrusted JSON (localStorage). Anything unexpected becomes idle. */
export function parseTimerState(value: unknown): TimerState {
  if (typeof value !== 'object' || value === null) return IDLE
  const s = value as Record<string, unknown>
  const config = parseConfig(s.config)
  if (!config) return IDLE
  if (s.phase === 'running' && isNum(s.startedAt) && isNum(s.endsAt)) {
    return { phase: 'running', config, startedAt: s.startedAt, endsAt: s.endsAt }
  }
  if (s.phase === 'paused' && isNum(s.startedAt) && isNum(s.remainingMs) && s.remainingMs >= 0) {
    return { phase: 'paused', config, startedAt: s.startedAt, remainingMs: s.remainingMs }
  }
  if (s.phase === 'break' && isNum(s.endsAt)) return { phase: 'break', config, endsAt: s.endsAt }
  return IDLE
}
