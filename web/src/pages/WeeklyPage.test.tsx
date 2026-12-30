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
  expect(await screen.findByRole('heading', { name: '2 to 8 Mar' }, { timeout: 15_000 })).toBeInTheDocument()
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 2, name: 'Nothing finished,one slipped.' })).toBeInTheDocument()
  expect(screen.getByText('1 h 30 m of focus. 1 card is waiting, 6 by Tue 10 Mar.')).toBeInTheDocument()
  expect(screen.getByText('9 to 10 Mar, 2.83 h of class')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Due next' })).getByText('1.33 h class')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Studied' })).getByRole('link', { name: 'CMSC 1411 h 30 m' })).toHaveAttribute('href', '/courses/CMSC%20141')

  // The tick burns for five seconds before it counts, so Undo has time.
  await userEvent.click(within(screen.getByRole('region', { name: 'Slipped' })).getByRole('button', { name: 'Mark Essay done' }))
  await waitFor(() => expect(screen.getByRole('region', { name: 'Finished' })).toHaveTextContent('EssayCMSC 141, Sun 8, 08:00'), { timeout: 9_000 })
  expect(screen.getByRole('region', { name: 'Slipped' })).toHaveTextContent('Everything due this week got done.')
  expect(screen.getByRole('heading', { name: 'One finished,nothing slipped.' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Week before' }))
  await waitFor(() => expect(urls()).toContain('/api/weekly?date=2026-02-23'))
}, 30_000)

it('moves what slipped to today in one press', async () => {
  const urls = setup()
  await userEvent.click(await screen.findByRole('button', { name: 'Move it to today' }))
  expect(await screen.findByText(/^Moved to tonight/)).toBeInTheDocument()
  expect(urls()).toContain('/api/tasks/1')
})

it('blames the link, not the server, for a week it cannot read', async () => {
  setup('/weekly?week=yesterday')
  expect(await screen.findByText('That is not a week.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open this week' })).toHaveAttribute('href', '/weekly')
})
