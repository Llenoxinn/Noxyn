import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import { groupByCourse } from '../features/classroom/group'
import { ClassroomPage } from './ClassroomPage'

vi.setConfig({ testTimeout: 30000 })

const coursework = [
  { id: 'c1', courseCode: 'CMSC 127', title: 'ER diagram', dueAt: '2026-03-06T15:59:00Z', state: 'assigned', sample: true },
  { id: 'c2', courseCode: 'CMSC 141', title: 'DFA set', dueAt: null, state: 'graded', sample: true },
]
const announcements = [{ id: 'a1', courseCode: 'CMSC 127', text: 'Quiz on Friday', postedAt: '2026-03-01T02:00:00Z', sample: true }]

function setup() {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/tasks' && init?.method === 'POST') return Promise.resolve(Response.json({ id: 1 }, { status: 201 }))
    const body = url.endsWith('/status') ? { connected: false, mode: 'sample' } : url.endsWith('/coursework') ? coursework : url.endsWith('/announcements') ? announcements : []
    return Promise.resolve(Response.json(body))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <ClassroomPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('ClassroomPage', () => {
  it('explains that Classroom is not connected and badges every item as Sample', async () => {
    const fetchMock = setup()
    expect(screen.getByRole('heading', { name: 'Not connected' })).toBeInTheDocument()
    expect(screen.getByText(/read-only/)).toBeInTheDocument()
    expect(screen.getByText('docs/specs/m0-classroom-spike.md')).toBeInTheDocument()
    await screen.findByText('ER diagram')
    await screen.findByText('Quiz on Friday')
    expect(screen.getAllByText('Sample')).toHaveLength(3)
    expect(screen.getByText('Due Fri, Mar 6, 11:59 PM')).toBeInTheDocument()
    expect(screen.getByText('No due date')).toBeInTheDocument()
    for (const [url] of fetchMock.mock.calls) expect(String(url).startsWith('/api/')).toBe(true)
  })

  it('Add as task creates a manual assignment and shows a toast', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = setup()
    const row = (await screen.findByText('ER diagram')).closest('li')!
    await user.click(within(row).getByRole('button', { name: /Add "ER diagram" as task/ }))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(post?.[0]).toBe('/api/tasks')
    expect(JSON.parse(post![1]!.body as string)).toEqual({
      title: 'ER diagram',
      courseCode: 'CMSC 127',
      dueAt: '2026-03-06T15:59:00Z',
      type: 'assignment',
      priority: 'normal',
    })
    expect(await screen.findByText('Added "ER diagram" as a task')).toBeInTheDocument()
    expect(within(row).getByRole('button')).toBeDisabled()
  })
})

describe('groupByCourse', () => {
  it('groups in first-seen order', () => {
    const g = groupByCourse([{ courseCode: 'B', n: 1 }, { courseCode: 'A', n: 2 }, { courseCode: 'B', n: 3 }])
    expect(g.map((x) => x.courseCode)).toEqual(['B', 'A'])
    expect(g[0].items.map((i) => i.n)).toEqual([1, 3])
  })
})
