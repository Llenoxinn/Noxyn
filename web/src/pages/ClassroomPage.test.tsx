import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import { ClassroomPage } from './ClassroomPage'

const coursework = [
  { id: 'c1', courseCode: 'CMSC 127', title: 'ER diagram', dueAt: '2027-03-19T15:59:00Z', state: 'assigned', sample: true },
  { id: 'c2', courseCode: 'CMSC 133', title: 'Lab 4 report', dueAt: '2027-03-08T02:41:00Z', state: 'turned_in', sample: true },
  { id: 'c3', courseCode: 'MATH 10', title: 'Quiz 2', dueAt: null, state: 'graded', sample: true },
]
const announcements = [{ id: 'a1', courseCode: 'CMSC 133', text: 'Bring the handout', postedAt: '2027-03-08T00:00:00Z', sample: true }]
let posts: unknown[] = []
let failAdd = false

function setup(path = '/classroom') {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts.push({ url, body: JSON.parse(init.body as string) })
      return Promise.resolve(failAdd ? Response.json({}, { status: 500 }) : Response.json({ id: 1 }, { status: 201 }))
    }
    return Promise.resolve(Response.json(url.endsWith('/coursework') ? coursework : announcements))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <ClassroomPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

beforeEach(() => {
  posts = []
  failAdd = false
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-08T05:10:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ClassroomPage', () => {
  it('says it is not connected and shows no data of its own', async () => {
    const fetchMock = setup()
    expect(screen.getByRole('heading', { name: 'Your deadlines live in another tab.' })).toBeInTheDocument()
    expect(screen.getByText(/never turn anything in/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('Connect Classroom says it is not built yet and shows the sample, labelled; Disconnect goes back', async () => {
    const user = userEvent.setup()
    const fetchMock = setup()
    await act(() => new Promise((done) => setTimeout(done, 500)))
    await user.click(screen.getByRole('button', { name: 'Connect Classroom' }))
    expect(await screen.findByText('Classroom is not built yet')).toBeInTheDocument()
    expect(await screen.findByText('sample data, read-only')).toBeInTheDocument()
    const row = (await screen.findByText('ER diagram')).closest('li')!
    expect(within(row).getByText('CMSC 127, Fri 19 Mar')).toBeInTheDocument()
    expect(screen.getByText('CMSC 133, today, 10:41')).toBeInTheDocument()
    expect(screen.getByText('turned in')).toBeInTheDocument()
    expect(screen.getByText('returned')).toBeInTheDocument()
    expect(await screen.findByText('Bring the handout')).toBeInTheDocument()
    expect(screen.getByText('this morning')).toBeInTheDocument()
    for (const [url] of fetchMock.mock.calls) expect(String(url).startsWith('/api/classroom/')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByRole('button', { name: 'Connect Classroom' })).toBeInTheDocument()
  })

  it('Add as task creates an assignment once and the button says Added', async () => {
    const user = userEvent.setup()
    setup('/classroom?sample')
    const row = (await screen.findByText('ER diagram')).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Add "ER diagram" as task' }))
    await waitFor(() => expect(within(row).getByRole('button')).toHaveTextContent('Added'))
    expect(within(row).getByRole('button')).toBeDisabled()
    expect(posts).toEqual([
      { url: '/api/tasks', body: { title: 'ER diagram', courseCode: 'CMSC 127', dueAt: '2027-03-19T15:59:00Z', type: 'assignment', priority: 'normal' } },
    ])
  })

  it('says so when adding fails, and the button can be pressed again', async () => {
    failAdd = true
    const user = userEvent.setup()
    setup('/classroom?sample')
    const row = (await screen.findByText('ER diagram')).closest('li')!
    await user.click(within(row).getByRole('button'))
    expect(await screen.findByText('That did not save')).toBeInTheDocument()
    expect(within(row).getByRole('button')).toHaveTextContent('Add as task')
    expect(within(row).getByRole('button')).toBeEnabled()
  })
})
