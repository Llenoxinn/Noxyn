import { describe, expect, it } from 'vitest'
import {
  IDLE,
  type TimerConfig,
  type TimerState,
  addMinutes,
  discard,
  parseTimerState,
  pause,
  remainingMs,
  resume,
  skip,
  start,
  stop,
  tick,
} from './timerMachine'

const MIN = 60_000
const config: TimerConfig = { focusMin: 25, breakMin: 5, courseCode: 'CMSC 141', taskId: null }
const T0 = Date.parse('2026-12-09T02:00:00Z')

describe('timerMachine', () => {
  it('starts running with an end timestamp', () => {
    const s = start(config, T0)
    expect(s).toMatchObject({ phase: 'running', startedAt: T0, endsAt: T0 + 25 * MIN })
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN)
  })

  it('never reports negative remaining time', () => {
    expect(remainingMs(start(config, T0), T0 + 99 * MIN)).toBe(0)
    expect(remainingMs(IDLE, T0)).toBe(0)
  })

  it('tick before the end changes nothing', () => {
    const s = start(config, T0)
    expect(tick(s, T0 + 24 * MIN)).toEqual({ state: s, record: null })
  })

  it('tick at the end records a completed session and enters break', () => {
    const { state, record } = tick(start(config, T0), T0 + 26 * MIN)
    expect(record).toEqual({
      courseCode: 'CMSC 141',
      taskId: null,
      startedAt: new Date(T0).toISOString(),
      endedAt: new Date(T0 + 25 * MIN).toISOString(),
      plannedMinutes: 25,
      completed: true,
    })
    expect(state).toMatchObject({ phase: 'break', endsAt: T0 + 25 * MIN + 5 * MIN })
  })

  it('a finished break goes idle with no record; a zero break goes straight to idle', () => {
    const brk = tick(start(config, T0), T0 + 25 * MIN).state
    expect(tick(brk, T0 + 31 * MIN)).toEqual({ state: IDLE, record: null })
    expect(tick(start({ ...config, breakMin: 0 }, T0), T0 + 25 * MIN).state).toEqual(IDLE)
  })

  it('pause freezes the remaining time and resume moves the end', () => {
    const paused = pause(start(config, T0), T0 + 10 * MIN)
    expect(paused).toMatchObject({ phase: 'paused', remainingMs: 15 * MIN })
    expect(remainingMs(paused, T0 + 60 * MIN)).toBe(15 * MIN)
    expect(tick(paused, T0 + 60 * MIN).record).toBeNull()
    const resumed = resume(paused, T0 + 20 * MIN)
    expect(resumed).toMatchObject({ phase: 'running', endsAt: T0 + 35 * MIN })
  })

  it('pause and resume ignore the wrong phase', () => {
    expect(pause(IDLE, T0)).toBe(IDLE)
    expect(resume(start(config, T0), T0)).toEqual(start(config, T0))
  })

  it('a paused session completes with active time only after resume', () => {
    const resumed = resume(pause(start(config, T0), T0 + 10 * MIN), T0 + 20 * MIN)
    const { record } = tick(resumed, T0 + 35 * MIN)
    expect(record?.completed).toBe(true)
    expect(Date.parse(record!.endedAt) - Date.parse(record!.startedAt)).toBe(25 * MIN)
  })

  it('stop records the active time as incomplete', () => {
    const { state, record } = stop(start(config, T0), T0 + 10 * MIN)
    expect(state).toEqual(IDLE)
    expect(record).toMatchObject({ plannedMinutes: 25, completed: false })
    expect(Date.parse(record!.endedAt) - Date.parse(record!.startedAt)).toBe(10 * MIN)
  })

  it('stop while paused uses the time elapsed before the pause', () => {
    const paused = pause(start(config, T0), T0 + 7 * MIN)
    const { record } = stop(paused, T0 + 50 * MIN)
    expect(Date.parse(record!.endedAt) - Date.parse(record!.startedAt)).toBe(7 * MIN)
  })

  it('stop right after start records nothing', () => {
    expect(stop(start(config, T0), T0 + 500).record).toBeNull()
    expect(stop(IDLE, T0)).toEqual({ state: IDLE, record: null })
  })

  it('skip ends the focus early into the break, and skips a break to idle', () => {
    const early = skip(start(config, T0), T0 + 12 * MIN)
    expect(early.record).toMatchObject({ completed: false })
    expect(early.state).toMatchObject({ phase: 'break', endsAt: T0 + 17 * MIN })
    expect(skip(early.state, T0 + 13 * MIN)).toEqual({ state: IDLE, record: null })
  })

  it('restores exactly after a reload: a persisted state is a plain JSON round trip', () => {
    const s = start(config, T0)
    const back = parseTimerState(JSON.parse(JSON.stringify(s)))
    expect(back).toEqual(s)
    expect(remainingMs(back, T0 + 5 * MIN)).toBe(20 * MIN)
  })

  it('a session that ended while the page was closed completes on the next tick', () => {
    const back = parseTimerState(JSON.parse(JSON.stringify(start(config, T0))))
    const { record, state } = tick(back, T0 + 40 * MIN)
    expect(record?.completed).toBe(true)
    expect(state.phase).toBe('break')
  })

  it.each([
    null,
    undefined,
    'x',
    3,
    {},
    { phase: 'running' },
    { phase: 'running', config: {}, startedAt: 'a', endsAt: 1 },
    { phase: 'paused', config, startedAt: 1, remainingMs: -5 },
  ])('parseTimerState falls back to idle for junk %#', (junk) => {
    expect(parseTimerState(junk)).toEqual(IDLE)
  })

  it('parses every valid phase', () => {
    const states: TimerState[] = [start(config, T0), pause(start(config, T0), T0 + MIN), tick(start(config, T0), T0 + 25 * MIN).state]
    for (const s of states) expect(parseTimerState(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })

  it('addMinutes extends running and paused blocks and ignores idle/break', () => {
    const running = addMinutes(start(config, T0), 5)
    expect(running).toMatchObject({ phase: 'running', config: { focusMin: 30 }, endsAt: T0 + 30 * MIN })
    expect(remainingMs(running, T0 + 10 * MIN)).toBe(20 * MIN)

    const paused = addMinutes(pause(start(config, T0), T0 + 10 * MIN), 5)
    expect(paused).toMatchObject({ phase: 'paused', config: { focusMin: 30 }, remainingMs: 20 * MIN })

    expect(addMinutes(IDLE, 5)).toBe(IDLE)
    const brk = tick(start(config, T0), T0 + 25 * MIN).state
    expect(addMinutes(brk, 5)).toBe(brk)
  })

  it('discard resets to idle with no session record', () => {
    expect(discard(start(config, T0))).toEqual({ state: IDLE, record: null })
    expect(discard(pause(start(config, T0), T0 + 10 * MIN))).toEqual({ state: IDLE, record: null })
    expect(discard(IDLE)).toEqual({ state: IDLE, record: null })
  })
})
