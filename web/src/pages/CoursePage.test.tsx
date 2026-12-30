import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'

const courses = [
  { code: 'CMSC 141', title: 'Automata and Language Theory', type: 'Major', units: 3, credited: true },
  { code: 'DOJO', title: 'Dojo', type: 'Practice', units: 0, credited: false },
  { code: 'PE 2', title: 'Physical Education', type: 'PE', units: 2, credited: false },
]
const tasks = [{ id: 1, title: 'DFA problem set', details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', dueAt: '2027-03-09T09:00:00Z', completedAt: null, createdAt: '', updatedAt: '' }]
const schedule = [{ id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '15:00', endTime: '16:30', room: 'ICS Lec 2', kind: 'lecture' }]
const note = { id: 7, courseCode: 'CMSC 141', title: 'Pumping lemma', tags: [], updatedAt: '2027-03-06T02:00:00Z', excerpt: '' }
const storedFile = { id: 11, courseCode: 'CMSC 141', name: 'Syllabus.pdf', kind: 'pdf', week: null, isSyllabus: true, pageCount: 4, currentPage: 2, size: 1024, addedAt: '2027-03-01T00:00:00Z', missing: false }
let calls: string[] = []

function stubApi() {
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`)
      const body = url.startsWith('/api/courses') ? courses
        : url.startsWith('/api/tasks') ? (url.includes('PE') ? [] : tasks)
        : url.startsWith('/api/schedule') ? schedule
        : url === '/api/files' ? [storedFile]
        : url === '/api/notes/7' ? { ...note, body: 'Q: one\nA: 1\n\nQ: two\nA: 2\n', createdAt: '' }
        : url.startsWith('/api/notes') ? (url.includes('PE') ? [] : [note])
        : []
      return Promise.resolve(Response.json(body))
    }),
  )
}

function renderAt(path: string) {
  stubApi()
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const page = () => within(document.querySelector('.course') as HTMLElement)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-08T05:10:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('CoursePage', () => {
  it('shows the course, its class times, open tasks, notes with their cards and tools', async () => {
    renderAt('/courses/CMSC%20141')
    expect(await screen.findByRole('heading', { level: 1, name: 'Automata and Language Theory' })).toBeInTheDocument()
    expect(page().getByText('cmsc-141/')).toBeInTheDocument()
    expect(await page().findByText(/Tue 15:00/, { selector: '.course header p' })).toBeInTheDocument()
    expect(await page().findByRole('button', { name: 'Mark DFA problem set done' })).toBeInTheDocument()
    expect(await page().findByText('2 cards, Sat')).toBeInTheDocument()
    expect(page().getByRole('link', { name: /Pumping lemma/ })).toHaveAttribute('href', '/notes/7')
    expect(page().getByRole('link', { name: 'Practice' })).toHaveAttribute('href', '/review?course=CMSC%20141')
    expect(await page().findByRole('link', { name: /Syllabus\.pdf/ })).toHaveAttribute('href', '/files/cmsc141/11')
    expect(page().getByRole('link', { name: 'Shelf' })).toHaveAttribute('href', '/files/cmsc141')
    expect(page().getByRole('link', { name: 'DFA simulator' })).toHaveAttribute('href', '/tools/dfa')
  })

  it('Details shows what the header leaves out', async () => {
    const user = userEvent.setup()
    renderAt('/courses/CMSC%20141')
    await page_ready()
    await user.click(page().getByRole('button', { name: 'Details' }))
    expect(page().getByText('Major, 3 units, credited.')).toBeInTheDocument()
    expect(page().getByText('Tue 15:00 to 16:30, lecture, ICS Lec 2')).toBeInTheDocument()
  })

  it('ticking a task takes it off after the fuse, and Undo keeps it', async () => {
    const user = userEvent.setup()
    renderAt('/courses/CMSC%20141')
    const box = await screen.findByRole('button', { name: 'Mark DFA problem set done' })
    await act(() => new Promise((done) => setTimeout(done, 500)))
    await user.click(box)
    await user.click(page().getByRole('button', { name: 'Undo' }))
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([])
  })

  it('a course with nothing in it says so, and links to its files shelf', async () => {
    renderAt('/courses/PE%202')
    expect(await screen.findByText('Nothing open here.')).toBeInTheDocument()
    expect(screen.getByText('No notes yet. Write the one thing you would forget first.')).toBeInTheDocument()
    expect(screen.getByText('No tools for this one.')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Open the files shelf/ })).toHaveAttribute('href', '/files/pe2')
  })

  it('tracks absences for classes only, not for Dojo', async () => {
    stubApi()
    renderAt('/courses/PE%202')
    expect(await screen.findByRole('heading', { name: 'absences/' })).toBeInTheDocument()
    cleanup()
    renderAt('/courses/DOJO')
    expect(await screen.findByRole('heading', { name: 'links/' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'absences/' })).not.toBeInTheDocument()
  })

  it('an unknown code cuts class', async () => {
    renderAt('/courses/NOPE%20999')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'This page cut class.' })).toBeInTheDocument())
  })
})

async function page_ready() {
  await screen.findByRole('heading', { level: 1, name: 'Automata and Language Theory' })
  await screen.findByText(/Tue 15:00/, { selector: '.course header p' })
}
