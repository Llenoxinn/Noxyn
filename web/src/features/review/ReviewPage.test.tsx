import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { ReviewCard } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { ReviewPage } from '../../pages/ReviewPage'
import { ReviewDueCard } from './ReviewDueCard'

const card = (n: number, courseCode = 'CMSC 141'): ReviewCard => ({
  cardKey: `key${n}`,
  noteId: 1,
  noteTitle: 'DFA basics',
  courseCode,
  question: `Question ${n}?`,
  answer: `Answer ${n}`,
  box: 1,
  dueAt: '2026-12-09T00:00:00Z',
})

const courses = [
  { code: 'CMSC 141', title: 'Theory', type: 'Major', units: 3, credited: true },
  { code: 'PE 2', title: '', type: 'PE', units: 2, credited: false },
]

function stub(due: ReviewCard[], stats = { total: due.length, byCourse: [] as { courseCode: string; due: number }[], nextDueAt: null as string | null }) {
  const fn = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return Promise.resolve(Response.json(due[0]))
    if (url.startsWith('/api/review/due')) return Promise.resolve(Response.json(due))
    if (url.startsWith('/api/review/stats')) return Promise.resolve(Response.json(stats))
    if (url.startsWith('/api/courses')) return Promise.resolve(Response.json(courses))
    return Promise.resolve(Response.json([]))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderAt(path: string, ui = <ReviewPage />) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>{ui}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('ReviewPage', () => {
  it('reveals with Space, grades with 1 and 2, then summarizes with the next due date', async () => {
    const fn = stub([card(1), card(2)], { total: 2, byCourse: [], nextDueAt: '2026-12-11T04:00:00Z' })
    const user = userEvent.setup()
    renderAt('/review')

    expect(await screen.findByText('Question 1?')).toBeInTheDocument()
    expect(screen.queryByText('Answer 1')).not.toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByText('Answer 1')).toBeInTheDocument()
    await user.keyboard('2')

    expect(await screen.findByText('Question 2?')).toBeInTheDocument()
    await user.keyboard(' ')
    await user.keyboard('1')

    expect(await screen.findByText(/1 of 2/)).toBeInTheDocument()
    expect(screen.getByText(/Next review/)).toHaveTextContent('Dec 11')
    const posts = fn.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts.map(([url, init]) => [url, JSON.parse(String(init?.body))])).toEqual([
      ['/api/review/key1', { result: 'good' }],
      ['/api/review/key2', { result: 'again' }],
    ])
  })

  it('ignores 1 and 2 until the answer is shown', async () => {
    stub([card(1)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard('2')
    expect(screen.getByText('Question 1?')).toBeInTheDocument()
    expect(screen.queryByText(/of 1/)).not.toBeInTheDocument()
  })

  it('filters by the course query parameter', async () => {
    const fn = stub([card(1)])
    renderAt('/review?course=CMSC%20141')
    await screen.findByText('Question 1?')
    expect(fn.mock.calls.some(([url]) => String(url) === '/api/review/due?courseCode=CMSC+141')).toBe(true)
  })

  it('shows an empty state when nothing is due', async () => {
    stub([], { total: 0, byCourse: [], nextDueAt: '2026-12-12T00:00:00Z' })
    renderAt('/review')
    expect(await screen.findByText('Nothing due')).toBeInTheDocument()
  })
})

describe('ReviewDueCard', () => {
  it('shows the due count with a Start link', async () => {
    stub([], { total: 5, byCourse: [], nextDueAt: null })
    renderAt('/', <ReviewDueCard />)
    expect(await screen.findByText('5 cards due')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/review')
  })

  it('renders nothing when no cards are due', async () => {
    const fn = stub([], { total: 0, byCourse: [], nextDueAt: null })
    renderAt('/', <ReviewDueCard />)
    await waitFor(() => expect(fn).toHaveBeenCalled())
    expect(screen.queryByText(/cards? due/)).not.toBeInTheDocument()
  })
})
