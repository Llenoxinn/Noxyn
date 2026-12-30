import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { ToastProvider } from '../components/ui'

const courses = ['CMSC 141', 'CMSC 127'].map((code) => ({ code, title: code, type: 'Major', units: 3, credited: true }))
const task = (id: number, title: string, dueAt: string | null, extra: Partial<TaskItem> = {}): TaskItem => ({
  id, title, details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', dueAt, completedAt: null, createdAt: '', updatedAt: '', ...extra,
})
let tasks: TaskItem[] = []
let calls: { method: string; url: string; body?: Record<string, unknown> }[] = []

function stub() {
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined
      if (method !== 'GET') calls.push({ method, url, body })
      const id = Number(url.split('/')[3])
      // As the API does for a task that is already deleted.
      if (id && method !== 'GET' && !url.endsWith('/restore') && !tasks.some((t) => t.id === id)) return Promise.resolve(new Response(null, { status: 404 }))
      if (method === 'PATCH') tasks = tasks.map((t) => (t.id === id ? { ...t, completedAt: body!.completed ? new Date().toISOString() : null } : t))
      if (method === 'PUT') tasks = tasks.map((t) => (t.id === id ? { ...t, ...body } : t))
      const gone = method === 'DELETE' ? tasks.find((t) => t.id === id) : undefined
      if (gone) tasks = tasks.filter((t) => t.id !== id)
      if (method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
      if (url.endsWith('/restore')) tasks = [...tasks, task(1, 'DFA set', '2027-03-06T15:00:00Z')]
      const data = url.startsWith('/api/courses') ? courses : url.startsWith('/api/tasks') ? (method === 'GET' ? tasks : (tasks.find((t) => t.id === id) ?? {})) : url === '/api/semester' ? { startDate: null, endDate: null } : []
      return Promise.resolve(Response.json(data))
    }),
  )
}

function renderPage() {
  stub()
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={['/tasks']}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const row = (title: string) => screen.getByText(title, { selector: '.task b' }).closest('li')!
const heads = () => [...document.querySelectorAll('#app .cols > section .sec h2')].map((h) => h.textContent)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-08T05:10:00Z'))
  tasks = [
    task(1, 'DFA set', '2027-03-06T15:00:00Z'),
    task(2, 'ER diagram', '2027-03-08T06:00:00Z', { courseCode: 'CMSC 127', type: 'project' }),
    task(3, 'Lab 5', '2027-03-09T02:00:00Z'),
    task(4, 'Fitness log', '2027-03-20T00:00:00Z'),
    task(5, 'Lab 4 report', '2027-03-08T03:00:00Z', { completedAt: '2027-03-08T02:41:00Z' }),
    task(6, 'Old thing', '2027-03-01T03:00:00Z', { completedAt: '2027-03-01T02:00:00Z' }),
  ]
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('TasksPage', () => {
  it('groups open tasks, lists what was done today and counts by course', async () => {
    renderPage()
    await screen.findByText('DFA set')
    expect(heads()).toEqual(['overdue/', 'today/', 'this-week/', 'next/', 'done-today/'])
    expect(screen.queryByText('Old thing')).not.toBeInTheDocument()
    expect(within(row('Lab 4 report')).getByText('CMSC 141, 10:41')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.bycourse a[href="/courses/CMSC%20141"] span')).toHaveTextContent('3'))
    expect(document.querySelector('.bycourse a[href="/courses/CMSC%20127"] span')).toHaveTextContent('1')
  })

  it('a tick can be taken back while the fuse burns', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('DFA set')
    await act(() => new Promise((done) => setTimeout(done, 500)))
    await user.click(screen.getByRole('button', { name: 'Mark DFA set done' }))
    expect(row('DFA set')).toHaveClass('isdone')
    await user.click(within(row('DFA set')).getByRole('button', { name: 'Undo' }))
    expect(row('DFA set')).not.toHaveClass('isdone')
    expect(calls).toEqual([])
  })

  it('a finished task goes to done-today and its Undo brings it back', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('DFA set')
    await user.click(screen.getByRole('button', { name: 'Undo Lab 4 report' }))
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/api/tasks/5/complete', body: { completed: false } }))
    expect(await screen.findByRole('button', { name: 'Mark Lab 4 report done' })).toBeInTheDocument()
    expect(heads()).not.toContain('done-today/')
  })

  it('Tomorrow moves a late task and the slip puts it back', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('DFA set')
    await user.click(screen.getByRole('button', { name: 'More for DFA set' }))
    await user.click(within(row('DFA set')).getByRole('button', { name: 'Tomorrow' }))
    await waitFor(() => expect(calls[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/1', body: { title: 'DFA set', dueAt: '2027-03-09T15:00:00.000Z' } }))
    expect(await screen.findByText('Moved to Tue 9')).toBeInTheDocument()
    expect(heads()).not.toContain('overdue/')
    const undo = within(document.getElementById('toast')!).getByRole('button', { name: 'Undo' })
    await user.click(undo)
    await waitFor(() => expect(calls[1]).toMatchObject({ method: 'PUT', body: { dueAt: '2027-03-06T15:00:00Z' } }))
    await waitFor(() => expect(heads()).toContain('overdue/'))
  })

  it('Delete removes a task and Undo restores it', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('DFA set')
    await user.click(screen.getByRole('button', { name: 'More for DFA set' }))
    await user.click(within(row('DFA set')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Deleted')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'More for DFA set' })).not.toBeInTheDocument())
    await user.click(within(document.getElementById('toast')!).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls.map((c) => c.url)).toContain('/api/tasks/1/restore'))
    expect(await screen.findByRole('button', { name: 'More for DFA set' })).toBeInTheDocument()
  })

  it('Edit opens the dialog on that task', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('ER diagram')
    await user.click(screen.getByRole('button', { name: 'More for ER diagram' }))
    await user.click(within(row('ER diagram')).getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit task' })
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('ER diagram')
  })

  it('filters by status, course and type', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('DFA set')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const pick = (group: string, name: string) => user.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name }))
    await pick('Course', 'CMSC 127')
    expect(heads()).toEqual(['today/'])
    await pick('Type', 'Exam')
    expect(screen.getByText('No tasks match. Try a different filter.')).toBeInTheDocument()
    await pick('Type', 'All types')
    await pick('Course', 'All courses')
    await pick('Status', 'Done')
    expect(heads()).toEqual(['done/'])
    expect(screen.getByText('Old thing')).toBeInTheDocument()
  })

  it('says nothing is left when everything is done', async () => {
    tasks = [task(5, 'Lab 4 report', '2027-03-08T03:00:00Z', { completedAt: '2027-03-08T02:41:00Z' })]
    renderPage()
    expect(await screen.findByText('Nothing left. Suspicious.')).toBeInTheDocument()
    expect(heads()).toEqual(['done-today/'])
  })

  it('with no task at all offers to add one, also after the page has been up a while', async () => {
    tasks = []
    renderPage()
    expect(await screen.findByText('Two courses. Zero excuses.')).toBeInTheDocument()
    await act(() => new Promise((done) => setTimeout(done, 500)))
    fireEvent.click(within(document.querySelector('.state') as HTMLElement).getByRole('button', { name: 'Add a task' }))
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeInTheDocument()
  })
})

describe('TasksPage, pressed twice or too soon', () => {
  const later = () => act(() => new Promise((done) => setTimeout(done, 300)))
  const openRow = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await screen.findByText(title)
    await act(() => new Promise((done) => setTimeout(done, 500)))
    await user.click(screen.getByRole('button', { name: `More for ${title}` }))
  }
  const sent = (method: string) => calls.filter((c) => c.method === method)

  it('deleting right after a tick cancels the tick', async () => {
    const user = userEvent.setup()
    renderPage()
    await openRow(user, 'DFA set')
    await user.click(screen.getByRole('button', { name: 'Mark DFA set done' }))
    await user.click(within(row('DFA set')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('DFA set', { selector: '.task b' })).not.toBeInTheDocument())
    await later()
    expect(sent('PATCH')).toHaveLength(0)
    expect(screen.queryByText('That did not save')).not.toBeInTheDocument()
  })

  it('deleting a repeating task from the dialog while its tick burns shows no error', async () => {
    tasks = tasks.map((t) => (t.id === 1 ? { ...t, seriesId: 'abc' } : t))
    const user = userEvent.setup()
    renderPage()
    await openRow(user, 'DFA set')
    await user.click(screen.getByRole('button', { name: 'Mark DFA set done' }))
    await user.click(within(row('DFA set')).getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Delete this task' }))
    await waitFor(() => expect(screen.queryByText('DFA set', { selector: '.task b' })).not.toBeInTheDocument())
    await later()
    expect(screen.queryByText('That did not save')).not.toBeInTheDocument()
  })

  it('Delete pressed twice deletes once, and keeps its Undo', async () => {
    const user = userEvent.setup()
    renderPage()
    await openRow(user, 'DFA set')
    const button = within(row('DFA set')).getByRole('button', { name: 'Delete' })
    fireEvent.click(button)
    fireEvent.click(button)
    await later()
    expect(sent('DELETE')).toHaveLength(1)
    expect(screen.queryByText('That did not save')).not.toBeInTheDocument()
    expect(screen.getByText('Deleted')).toBeInTheDocument()
  })

  it('Tomorrow pressed twice moves the task once', async () => {
    const user = userEvent.setup()
    renderPage()
    await openRow(user, 'DFA set')
    const button = within(row('DFA set')).getByRole('button', { name: 'Tomorrow' })
    fireEvent.click(button)
    fireEvent.click(button)
    await later()
    expect(sent('PUT')).toHaveLength(1)
    expect(sent('PUT')[0].body).toMatchObject({ dueAt: '2027-03-09T15:00:00.000Z' })
  })
})
