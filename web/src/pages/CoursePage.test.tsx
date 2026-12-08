import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'

vi.setConfig({ testTimeout: 30000 })

const courses = [
  { code: 'CMSC 141', title: 'Introduction to the Theory of Computation', type: 'Major', units: 3, credited: true },
  { code: 'PE 2', title: '', type: 'PE', units: 2, credited: false },
]
const tasks = [{ id: 1, title: 'DFA problem set', details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', dueAt: '2026-03-06T09:00:00Z', completedAt: null, createdAt: '', updatedAt: '' }]
const schedule = [{ id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '13:00', endTime: '14:30', room: 'Rm 204', kind: 'lecture' }]
const notes = [{ id: 7, courseCode: 'CMSC 141', title: 'Pumping lemma', tags: [], updatedAt: '2026-03-01T00:00:00Z', excerpt: '' }]

function stubApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const body = url.startsWith('/api/courses') ? courses : url.startsWith('/api/tasks') ? tasks : url.startsWith('/api/schedule') ? schedule : url.startsWith('/api/notes') ? notes : []
      return Promise.resolve(Response.json(body))
    }),
  )
}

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

afterEach(() => vi.unstubAllGlobals())

describe('CoursePage', () => {
  it('shows header, open tasks, schedule, notes and tools for a URL-encoded code', async () => {
    stubApi()
    renderAt('/courses/CMSC%20141')
    expect(await screen.findByText('Introduction to the Theory of Computation', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Credited')).toBeInTheDocument()
    expect(screen.getByText('3 units')).toBeInTheDocument()
    expect(await screen.findByText('DFA problem set')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All tasks' })).toHaveAttribute('href', '/tasks')
    expect(screen.getByText(/Tuesday, 1:00 PM to 2:30 PM/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pumping lemma' })).toHaveAttribute('href', '/notes/7')
    expect(screen.getByRole('link', { name: /DFA simulator/ })).toHaveAttribute('href', '/tools/dfa')
  })

  it('shows empty states for a course with nothing in it', async () => {
    stubApi()
    renderAt('/courses/PE%202')
    expect(await screen.findByText('Not credited')).toBeInTheDocument()
    expect(await screen.findByText('Nothing open for this course.')).toBeInTheDocument()
    expect(await screen.findByText('No tools for this course yet.')).toBeInTheDocument()
  })

  it('shows a not-found state for an unknown code', async () => {
    stubApi()
    renderAt('/courses/NOPE%20999')
    expect(await screen.findByText('Course not found')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'NOPE 999' })).toBeInTheDocument()
  })
})
