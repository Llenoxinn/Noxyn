import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'

const task = (id: number, title: string, completedAt: string | null) => ({ id, title, details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', dueAt: '2026-03-04T15:59:00Z', completedAt, createdAt: '', updatedAt: '' })

function setup(path = '/weekly') {
  let done = false
  const review = () => ({
    weekStart: '2026-03-02',
    weekEnd: '2026-03-08',
    finished: done ? [task(1, 'Essay', '2026-03-08T00:00:00Z')] : [],
    slipped: done ? [] : [task(1, 'Essay', null)],
    study: { totalMinutes: 90, byCourse: [{ courseCode: 'CMSC 141', minutes: 90 }], byDay: [] },
    cardsDue: 1,
    cardsDueByNextWeek: 6,
    nextWeek: [{ date: '2026-03-09', classHours: 1.5, tasks: [task(2, 'Lab 6', null)] }, { date: '2026-03-10', classHours: 4 / 3, tasks: [] }],
  })
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      done = true
      return Promise.resolve(Response.json(task(1, 'Essay', '2026-03-08T00:00:00Z')))
    }
    if (url === '/api/weekly?date=yesterday') return Promise.resolve(Response.json({ errors: { date: ['Bad'] } }, { status: 400 }))
    return Promise.resolve(Response.json(url.startsWith('/api/weekly') ? review() : []))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return () => fetchMock.mock.calls.map(([url]) => url)
}

afterEach(() => vi.unstubAllGlobals())

it('shows the week, moves a finished task out of Slipped, and steps between weeks', async () => {
  const urls = setup()
  expect(await screen.findByText('Mar 2 to Mar 8, 2026')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Study time: 1 h 30 min' })).toBeInTheDocument()
  expect(screen.getByText('1 task due, 2.83 h of classes')).toBeInTheDocument()
  expect(screen.getByText('1.33 h of classes')).toBeInTheDocument()
  expect(screen.getByText(/1 card due now, 6 by the end/)).toBeInTheDocument()

  await userEvent.click(within(screen.getByRole('region', { name: 'Slipped (1)' })).getByRole('checkbox', { name: 'Mark "Essay" as done' }))
  expect(await screen.findByRole('region', { name: 'Finished (1)' })).toHaveTextContent('Essay')
  expect(screen.getByRole('region', { name: 'Slipped (0)' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Previous week' }))
  await waitFor(() => expect(urls()).toContain('/api/weekly?date=2026-02-23'))
})

it('blames the link, not the server, for a week it cannot read', async () => {
  setup('/weekly?week=yesterday')
  expect(await screen.findByText('That is not a week')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open this week' })).toHaveAttribute('href', '/weekly')
})
