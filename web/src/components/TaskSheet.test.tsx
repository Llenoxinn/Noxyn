import { QueryClientProvider } from '@tanstack/react-query'
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { TaskSheet } from './TaskSheet'

configure({ asyncUtilTimeout: 8000 })
import { ToastProvider } from './ui'

const courses = [{ code: 'CMSC 141', title: 'Theory', type: 'Major', units: 3, credited: true }]
let posts: unknown[] = []
let failRestore = false
const seriesReply = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 }, { id: 7 }]

function setup(task?: Parameters<typeof TaskSheet>[0]['task']) {
  posts = []
  failRestore = false
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' || init?.method === 'PUT') posts.push({ method: init.method, url, body: init.body ? JSON.parse(init.body as string) : null })
      if (init?.method === 'DELETE') posts.push({ method: init.method, url })
      if (failRestore && url.endsWith('/restore')) return Promise.resolve(new Response('{}', { status: 500 }))
      const data = url.startsWith('/api/courses')
        ? courses
        : init?.method === 'DELETE'
          ? { ids: [7, 8] }
          : url === '/api/tasks/series'
            ? seriesReply
            : {}
      return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ToastProvider>
        <TaskSheet open onClose={onClose} task={task} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return onClose
}
afterEach(() => vi.unstubAllGlobals())

describe('TaskSheet', () => {
  it('quick-add parses tags into chips and posts the task', async () => {
    const user = userEvent.setup()
    const onClose = setup()
    await user.type(screen.getByLabelText('What needs doing?'), 'DFA set fri 5pm #cmsc141 !high')
    expect(await screen.findByText('CMSC 141')).toBeInTheDocument()
    expect(screen.getByText('high priority')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'POST', url: '/api/tasks', body: { title: 'DFA set', courseCode: 'CMSC 141', priority: 'high' } })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('rejects an empty title without calling the API', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the task a title.')
    expect(posts).toHaveLength(0)
  })

  it('edit mode is prefilled and saves with PUT', async () => {
    const user = userEvent.setup()
    setup({
      id: 7, title: 'Essay', details: 'draft', courseCode: 'CMSC 141', type: 'project', priority: 'low',
      dueAt: '2026-03-13T09:00:00Z', completedAt: null, createdAt: '', updatedAt: '',
    })
    expect(screen.getByLabelText('Title')).toHaveValue('Essay')
    expect(screen.getByLabelText('Title')).toHaveAttribute('maxlength', '200') // same limit as the API
    expect(screen.getByLabelText('Due (Manila time)')).toHaveValue('2026-03-13T17:00')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/7', body: { title: 'Essay', type: 'project', priority: 'low', dueAt: '2026-03-13T09:00:00.000Z' } })
  })

  it('saving keeps the planned block the form has no fields for', async () => {
    const user = userEvent.setup()
    setup({
      id: 7, title: 'Essay', details: null, courseCode: null, type: 'project', priority: 'low', dueAt: null,
      plannedStartAt: '2026-03-12T11:00:00Z', estimateMinutes: 90, completedAt: null, createdAt: '', updatedAt: '',
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', body: { plannedStartAt: '2026-03-12T11:00:00Z', estimateMinutes: 90 } })
  })

  const seriesTask = {
    id: 7, title: 'Lab report', details: null, courseCode: 'CMSC 141', type: 'assignment' as const, priority: 'normal' as const,
    dueAt: '2026-03-13T15:59:00Z', completedAt: null, createdAt: '', updatedAt: '', seriesId: 'abc',
  }

  it('creates a weekly series from the due date, chosen days and end date', async () => {
    const user = userEvent.setup()
    const onClose = setup()
    await user.type(screen.getByLabelText('What needs doing?'), 'Lab report')
    await user.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-06T23:59' } })
    await user.click(screen.getByLabelText('Repeat weekly'))
    expect(screen.getByLabelText('Fri')).toBeChecked() // the due date's weekday is chosen for you
    await user.click(screen.getByLabelText('Mon'))
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '2026-03-27' } })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      method: 'POST',
      url: '/api/tasks/series',
      body: { title: 'Lab report', days: [1, 5], time: '23:59', startDate: '2026-03-06', endDate: '2026-03-27' },
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(await screen.findByText('Added 7 "Lab report" tasks')).toBeInTheDocument()
  })

  it('a weekly series needs a due date, a day and an end date before it calls the API', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(screen.getByLabelText('What needs doing?'), 'Lab report')
    await user.click(screen.getByRole('button', { name: /More options/ }))
    await user.click(screen.getByLabelText('Repeat weekly'))
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Set a due date and time for the first one.')
    expect(screen.getByLabelText('Due (Manila time)')).toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-06T23:59' } })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose when the series ends.')
    expect(screen.getByLabelText('Until')).toHaveAttribute('aria-invalid', 'true')
    expect(posts).toHaveLength(0)
  })

  it('a one-off task has no repeat choice when edited', () => {
    setup({
      id: 9, title: 'Essay', details: null, courseCode: null, type: 'project', priority: 'low',
      dueAt: null, completedAt: null, createdAt: '', updatedAt: '', seriesId: null,
    })
    expect(screen.queryByRole('radiogroup', { name: 'Change' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
  })

  it('editing a repeating task asks this one or this and later', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    const scope = screen.getByRole('radiogroup', { name: 'Change' })
    expect(scope).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'This task' })).toBeChecked()

    await user.click(screen.getByRole('radio', { name: 'This and later' }))
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Lab report v2')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/7?scope=later', body: { title: 'Lab report v2' } })
  })

  it('preselects "this and later" when the owner chose that habit', () => {
    localStorage.setItem('nx-series', '"later"')
    setup(seriesTask)
    expect(screen.getByRole('radio', { name: 'This and later' })).toBeChecked()
    localStorage.removeItem('nx-series')
  })

  it('editing this task only saves without a scope', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/7' })
  })

  it('deletes this and later, and Undo restores every deleted task', async () => {
    const user = userEvent.setup()
    const onClose = setup(seriesTask)
    await user.click(screen.getByRole('radio', { name: 'This and later' }))
    await user.click(screen.getByRole('button', { name: 'Delete this and later' }))
    await waitFor(() => expect(posts).toContainEqual({ method: 'DELETE', url: '/api/tasks/7?scope=later' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(posts.filter((p) => (p as { url: string }).url.endsWith('/restore')).map((p) => (p as { url: string }).url)).toEqual([
        '/api/tasks/7/restore',
        '/api/tasks/8/restore',
      ]),
    )
  })

  it('deletes only this occurrence by default', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    await user.click(screen.getByRole('button', { name: 'Delete this task' }))
    await waitFor(() => expect(posts).toContainEqual({ method: 'DELETE', url: '/api/tasks/7' }))
  })

  it('always includes the due date weekday, even after the due date moves', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(screen.getByLabelText('What needs doing?'), 'Lab report')
    await user.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-06T23:59' } })
    await user.click(screen.getByLabelText('Repeat weekly'))
    await user.click(screen.getByLabelText('Mon'))
    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-07T23:59' } })
    expect(screen.getByLabelText('Sat')).toBeChecked()
    expect(screen.getByLabelText('Sat')).toBeDisabled()
    expect(screen.getByLabelText('Fri')).not.toBeChecked() // only the old due day, never ticked by the owner
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '2026-03-27' } })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ url: '/api/tasks/series', body: { days: [1, 6], startDate: '2026-03-07' } })
  })

  it('a server error on the days is tied to the day group', async () => {
    const user = userEvent.setup()
    setup()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          url.startsWith('/api/courses')
            ? new Response(JSON.stringify(courses), { status: 200, headers: { 'Content-Type': 'application/json' } })
            : new Response(JSON.stringify({ title: 'Invalid', status: 400, errors: { days: ['None of the chosen weekdays falls between the start and end dates.'] } }), {
                status: 400,
                headers: { 'Content-Type': 'application/problem+json' },
              }),
        ),
      ),
    )
    await user.type(screen.getByLabelText('What needs doing?'), 'Lab report')
    await user.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-06T23:59' } })
    await user.click(screen.getByLabelText('Repeat weekly'))
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '2026-03-27' } })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('None of the chosen weekdays')
    expect(screen.getByRole('group', { name: 'Repeat on' })).toHaveAttribute('aria-describedby', alert.id)
  })

  it('says so when Undo fails', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    await user.click(screen.getByRole('button', { name: 'Delete this task' }))
    failRestore = true
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Could not undo. Try again.')).toBeInTheDocument()
  })

  it('Every day and Weekdays fill in the day picker', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(screen.getByLabelText('What needs doing?'), 'Reading')
    await user.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.change(screen.getByLabelText('Due (Manila time)'), { target: { value: '2026-03-06T08:00' } })
    await user.click(screen.getByLabelText('Repeat weekly'))
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '2026-03-13' } })

    await user.click(screen.getByRole('button', { name: 'Every day' }))
    for (const name of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) expect(screen.getByLabelText(name)).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Weekdays' }))
    expect(screen.getByLabelText('Sun')).not.toBeChecked()
    expect(screen.getByLabelText('Sat')).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ body: { days: [1, 2, 3, 4, 5] } })
  })
})
