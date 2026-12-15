import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { TaskSheet } from './TaskSheet'

configure({ asyncUtilTimeout: 8000 })
import { ToastProvider } from './ui'

const courses = [{ code: 'CMSC 141', title: 'Theory', type: 'Major', units: 3, credited: true }]
let posts: unknown[] = []

function setup(task?: Parameters<typeof TaskSheet>[0]['task']) {
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' || init?.method === 'PUT') posts.push({ method: init.method, url, body: JSON.parse(init.body as string) })
      const data = url.startsWith('/api/courses') ? courses : {}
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
})
