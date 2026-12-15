import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import type { ScheduleSlot, TaskItem } from '../api/types'
import { ToastProvider } from '../components/ui'
import { ShellContext } from '../shell/ShellContext'
import { TodayPage } from './TodayPage'

configure({ asyncUtilTimeout: 8000 })

// Tuesday 2026-03-10 10:00 Manila
const NOW = new Date('2026-03-10T02:00:00Z')

const base = { details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', completedAt: null, createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z' } as const
const tasks: TaskItem[] = [
  { ...base, id: 1, title: 'Old problem set', dueAt: '2026-03-08T15:59:00Z' },
  { ...base, id: 2, title: 'Old reading', dueAt: '2026-03-09T01:00:00Z' },
  { ...base, id: 3, title: 'Afternoon quiz', dueAt: '2026-03-10T07:00:00Z' }, // 15:00
  { ...base, id: 4, title: 'Late submission', dueAt: '2026-03-10T15:59:00Z' }, // 23:59
  { ...base, id: 5, title: 'Someday', dueAt: null },
]
const schedule: ScheduleSlot[] = [
  { id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '13:00', endTime: '14:30', room: 'Rm 204', kind: 'lecture' },
]

let calls: { url: string; method: string; body: unknown }[]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined })
      let data: unknown = []
      if (url.startsWith('/api/tasks') && method === 'GET') data = tasks
      else if (url.startsWith('/api/tasks')) data = { ...tasks[0] }
      else if (url.startsWith('/api/schedule')) data = schedule
      return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderToday() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <ShellContext.Provider value={{ openTaskSheet: vi.fn(), openCommandPalette: vi.fn(), openShortcuts: vi.fn() }}>
            <TodayPage />
          </ShellContext.Provider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TodayPage', () => {
  it('groups tasks, shows 23:59 Manila under This evening, and the next class', async () => {
    renderToday()
    const evening = await screen.findByRole('region', { name: 'This evening' })
    expect(within(evening).getByText('Late submission')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Due today' })).getByText('Afternoon quiz')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Overdue' })).getByText('Old problem set')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Unscheduled' })).getByText('Someday')).toBeInTheDocument()
    expect(screen.getByText('Tuesday, 10 March')).toBeInTheDocument()
    expect(await screen.findByText('in 3 h')).toBeInTheDocument()
    expect(screen.getByText('Rm 204').closest('p')).toHaveTextContent('13:00–14:30Rm 204')
    expect(screen.getByText('in 3 h').closest('p')).toHaveTextContent('CMSC 141in 3 h')
  })

  it('only asks the API for open tasks', async () => {
    renderToday()
    await screen.findByText('Old problem set')
    expect(calls.some((c) => c.url.includes('/api/tasks?status=open'))).toBe(true)
  })

  it('Reschedule all to Today updates every overdue task', async () => {
    renderToday()
    await screen.findByText('2 overdue')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Today' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(2))
    const puts = calls.filter((c) => c.method === 'PUT')
    expect(puts.map((c) => c.url).sort()).toEqual(['/api/tasks/1', '/api/tasks/2'])
    for (const p of puts) expect(p.body).toMatchObject({ dueAt: '2026-03-10T15:59:00.000Z' })
    expect(await screen.findByText('Moved 2 tasks to today')).toBeInTheDocument()
  })

  it('completing a task shows an Undo toast that reopens it', async () => {
    const user = userEvent.setup()
    renderToday()
    await user.click(await screen.findByRole('checkbox', { name: 'Mark "Afternoon quiz" as done' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/tasks/3/complete', body: { completed: true } })
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(2))
    expect(calls.filter((c) => c.method === 'PATCH')[1].body).toEqual({ completed: false })
  })

  it('per-row Drop deletes and Undo restores the same task', async () => {
    const user = userEvent.setup()
    renderToday()
    await user.click(await screen.findByRole('button', { name: 'Drop: Old reading' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/tasks/2')).toBe(true))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')!.url).toBe('/api/tasks/2/restore')
  })
})
