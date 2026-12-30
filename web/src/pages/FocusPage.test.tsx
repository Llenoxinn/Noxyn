import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import { TIMER_KEY } from '../features/focus/focusStorage'
import { start } from '../features/focus/timerMachine'
import { startOfManilaDay } from '../lib/dates'

let posts: unknown[]
let patches: { url: string; body: unknown }[]

const sampleTasks = [
  {
    id: 1,
    title: 'DFA problem set',
    details: null,
    courseCode: 'CMSC 141',
    type: 'assignment',
    priority: 'high',
    dueAt: '2026-12-10T10:00:00Z',
    completedAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 2,
    title: 'ER diagram',
    details: null,
    courseCode: 'CMSC 127',
    type: 'project',
    priority: 'normal',
    dueAt: '2026-12-12T10:00:00Z',
    completedAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
]

beforeEach(() => {
  localStorage.clear()
  posts = []
  patches = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(init.body as string))
        return Promise.resolve(Response.json({}))
      }
      if (init?.method === 'PATCH') {
        patches.push({ url, body: JSON.parse(init.body as string) })
        return Promise.resolve(Response.json({}))
      }
      if (url.startsWith('/api/focus/stats')) {
        return Promise.resolve(
          Response.json({
            totalMinutes: 75,
            byCourse: [
              { courseCode: 'CMSC 141', minutes: 50 },
              { courseCode: null, minutes: 25 },
            ],
            byDay: [],
          }),
        )
      }
      if (url.startsWith('/api/focus')) {
        const todayStart = startOfManilaDay(new Date()).getTime()
        return Promise.resolve(
          Response.json([
            {
              id: 10,
              courseCode: 'CMSC 141',
              taskId: 1,
              startedAt: new Date(todayStart + 60_000).toISOString(),
              endedAt: new Date(todayStart + 51 * 60_000).toISOString(),
              plannedMinutes: 50,
              completed: true,
            },
            {
              id: 11,
              courseCode: null,
              taskId: null,
              startedAt: new Date(todayStart - 12 * 60 * 60_000).toISOString(),
              endedAt: new Date(todayStart - 12 * 60 * 60_000 + 25 * 60_000).toISOString(),
              plannedMinutes: 25,
              completed: true,
            },
          ]),
        )
      }
      if (url.startsWith('/api/tasks')) {
        return Promise.resolve(Response.json(sampleTasks))
      }
      return Promise.resolve(Response.json([]))
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('FocusPage', () => {
  it('shows last-7-days skyline, totals, and course legend', async () => {
    renderAt('/focus')
    expect(await screen.findByText(/1 h 15 min in 2 blocks/)).toBeInTheDocument()
    expect(screen.getByText('1 block today, 50 min')).toBeInTheDocument()
    const legend = document.querySelector('.legend') as HTMLElement
    expect(legend).not.toBeNull()
    expect(within(legend).getByText('CMSC 141')).toBeInTheDocument()
    expect(within(legend).getByText('50 min')).toBeInTheDocument()
    expect(within(legend).getByText('No course')).toBeInTheDocument()
    expect(within(legend).getByText('25 min')).toBeInTheDocument()
  })

  it('switches between 15, 25, and 50 minute presets and pre-selects ?task=<id>', async () => {
    const user = userEvent.setup()
    renderAt('/focus?task=2')
    const radio = await screen.findByRole('radio', { name: /ER diagram/ })
    expect(radio).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('button', { name: '15 min' }))
    expect(screen.getByRole('heading', { name: /next 15 minutes/i })).toBeInTheDocument()
    expect(screen.getByText('15 dark windows. One lights up every minute.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '50 min' }))
    expect(screen.getByRole('heading', { name: /next 50 minutes/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '25 min' }))
    expect(screen.getByRole('heading', { name: /next 25 minutes/i })).toBeInTheDocument()
  })

  it('starts, extends +5 min, shows FocusPill on another page, and stops immediately under 1 min', async () => {
    const user = userEvent.setup()
    renderAt('/focus')
    await user.click(await screen.findByRole('button', { name: 'Start' }))
    expect(within(screen.getByRole('main')).getByRole('timer')).toHaveTextContent(/^2[45]:\d\d$/)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(localStorage.getItem(TIMER_KEY)).toContain('"running"')

    await user.click(screen.getByRole('button', { name: 'Add 5 min' }))
    expect(within(screen.getByRole('main')).getByRole('timer')).toHaveTextContent(/^(29:5\d|30:00)$/)

    await user.click(screen.getAllByRole('link', { name: 'Tasks' })[0])
    await user.click(await screen.findByRole('link', { name: /^Focus timer, (29:5\d|30:00) left/ }))

    await user.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
    expect(localStorage.getItem(TIMER_KEY)).toBeNull()
    expect(posts).toHaveLength(0)
  })

  it('prompts to keep or discard when at least 1 minute has elapsed', async () => {
    const user = userEvent.setup()
    const startedAt = Date.now() - 11 * 60_000 - 5000
    localStorage.setItem(
      TIMER_KEY,
      JSON.stringify(start({ focusMin: 25, breakMin: 5, courseCode: 'CMSC 141', taskId: 1 }, startedAt)),
    )

    const first = renderAt('/focus')
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('heading', { name: '11 minutes still count.' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Carry on' }))
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Stop' }))
    await user.click(screen.getByRole('button', { name: 'Throw it away' }))
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
    expect(posts).toHaveLength(0)
    first.unmount()

    localStorage.setItem(
      TIMER_KEY,
      JSON.stringify(start({ focusMin: 25, breakMin: 5, courseCode: 'CMSC 141', taskId: 1 }, Date.now() - 11 * 60_000 - 5000)),
    )
    renderAt('/focus')
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    await user.click(screen.getByRole('button', { name: 'Keep the 11 minutes' }))
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ courseCode: 'CMSC 141', taskId: 1, completed: false })
  })

  it('allows marking the active task done during break', async () => {
    const user = userEvent.setup()
    localStorage.setItem(
      TIMER_KEY,
      JSON.stringify({
        phase: 'break',
        config: { focusMin: 25, breakMin: 5, courseCode: 'CMSC 141', taskId: 1 },
        endsAt: Date.now() + 5 * 60_000,
      }),
    )

    renderAt('/focus')
    expect(await screen.findByRole('heading', { name: 'Lights out.' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark the task done' }))
    expect(patches).toContainEqual({ url: '/api/tasks/1/complete', body: { completed: true } })
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('g then f opens the page and Focus is in the nav', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await screen.findByRole('link', { name: 'Today' })
    await user.keyboard('gf')
    expect(await screen.findByRole('heading', { name: /What gets the/i })).toBeInTheDocument()
  })
})
