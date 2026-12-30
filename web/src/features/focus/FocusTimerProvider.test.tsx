import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ToastProvider } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { FocusTimerProvider } from './FocusTimerProvider'
import { formatClock } from './focusLib'
import { TIMER_KEY } from './focusStorage'
import { useFocusTimer } from './FocusTimerContext'
import { start } from './timerMachine'

const MIN = 60_000
const T0 = Date.parse('2026-12-09T02:00:00Z')
const config = { focusMin: 25, breakMin: 5, courseCode: 'CMSC 141', taskId: null }

function Probe() {
  const t = useFocusTimer()
  return (
    <div>
      <p data-testid="phase">{t.state.phase}</p>
      <p data-testid="clock">{formatClock(t.remainingMs)}</p>
      <button onClick={() => t.start(config)}>start</button>
      <button onClick={t.pause}>pause</button>
      <button onClick={t.resume}>resume</button>
      <button onClick={() => t.addMinutes()}>plus5</button>
      <button onClick={t.stop}>stop</button>
      <button onClick={t.discard}>discard</button>
    </div>
  )
}

function mount() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ToastProvider>
        <FocusTimerProvider>
          <Probe />
        </FocusTimerProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

let posts: unknown[]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  localStorage.clear()
  document.title = 'Noxyn'
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') posts.push({ url, body: JSON.parse(init.body as string) })
      return Promise.resolve(Response.json({}))
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const text = (id: string) => screen.getByTestId(id).textContent

describe('FocusTimerProvider', () => {
  it('counts down from the stored end timestamp after a reload mid-session', async () => {
    localStorage.setItem(TIMER_KEY, JSON.stringify(start(config, T0)))
    vi.setSystemTime(T0 + 10 * MIN) // the page was closed for 10 minutes
    mount()
    expect(text('phase')).toBe('running')
    expect(text('clock')).toBe('15:00')

    await act(() => vi.advanceTimersByTimeAsync(5 * MIN))
    expect(text('clock')).toBe('10:00')
    expect(document.title).toBe('10:00 · Focus')
  })

  it('persists a started timer so a second mount (reload) restores it', async () => {
    const first = mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(3 * MIN))
    first.unmount()
    expect(document.title).toBe('Noxyn')

    vi.setSystemTime(Date.now() + 2 * MIN)
    mount()
    expect(text('phase')).toBe('running')
    expect(text('clock')).toBe('20:00')
  })

  it('posts the session once when the block finishes, then runs the break', async () => {
    mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(25 * MIN + 1000))
    expect(text('phase')).toBe('break')
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({
      url: '/api/focus',
      body: { courseCode: 'CMSC 141', plannedMinutes: 25, completed: true, startedAt: new Date(T0).toISOString(), endedAt: new Date(T0 + 25 * MIN).toISOString() },
    })

    await act(() => vi.advanceTimersByTimeAsync(5 * MIN))
    expect(text('phase')).toBe('idle')
    expect(posts).toHaveLength(1)
  })

  it('rings the Settings bell when a block ends, unless its own beep is on', async () => {
    const bell = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(25 * MIN + 1000))
    expect(bell.mock.calls).toEqual([['bell', 'timer']])
    bell.mockRestore()
  })

  it('a block that ended while the page was closed is posted on load', async () => {
    localStorage.setItem(TIMER_KEY, JSON.stringify(start(config, T0)))
    vi.setSystemTime(T0 + 40 * MIN)
    mount()
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ body: { completed: true } })
  })

  it('pause keeps the remaining time and stop saves the active minutes as incomplete', async () => {
    mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(10 * MIN))
    act(() => screen.getByText('pause').click())
    await act(() => vi.advanceTimersByTimeAsync(30 * MIN))
    expect(text('phase')).toBe('paused')
    expect(text('clock')).toBe('15:00')

    await act(() => {
      screen.getByText('stop').click()
      return vi.advanceTimersByTimeAsync(10)
    })
    expect(text('phase')).toBe('idle')
    expect(localStorage.getItem(TIMER_KEY)).toBeNull()
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ body: { completed: false, endedAt: new Date(T0 + 10 * MIN).toISOString() } })
  })

  it('survives unavailable storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    mount()
    act(() => screen.getByText('start').click())
    expect(text('phase')).toBe('running')
    vi.restoreAllMocks()
  })

  it('addMinutes adds 5 minutes by default and discard throws the block away without posting', async () => {
    mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(10 * MIN))
    expect(text('clock')).toBe('15:00')

    act(() => screen.getByText('plus5').click())
    expect(text('clock')).toBe('20:00')

    await act(() => {
      screen.getByText('discard').click()
      return vi.advanceTimersByTimeAsync(10)
    })
    expect(text('phase')).toBe('idle')
    expect(localStorage.getItem(TIMER_KEY)).toBeNull()
    expect(posts).toHaveLength(0)
  })

  it('plays the timer bell when a block finishes', async () => {
    const playSpy = vi.spyOn(Sound, 'play')
    mount()
    act(() => screen.getByText('start').click())
    await act(() => vi.advanceTimersByTimeAsync(25 * MIN + 1000))
    expect(playSpy).toHaveBeenCalledWith('bell', 'timer')
    playSpy.mockRestore()
  })
})
