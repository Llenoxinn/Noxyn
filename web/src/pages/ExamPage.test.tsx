import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient, keys } from '../api/hooks'
import { ToastProvider } from '../components/ui'

const DAY = 86_400_000
const due = new Date(Date.now() + 5 * DAY).toISOString()
const task = (id: number, title: string, type: string, dueAt: string | null) => ({ id, title, details: null, courseCode: 'CMSC 141', type, priority: 'normal', dueAt, completedAt: null, createdAt: '', updatedAt: '' })
const midterm = task(8, 'Midterm', 'exam', due)
const tasks = [task(1, 'Old exam', 'exam', '2020-01-01T00:00:00Z'), midterm, task(9, 'Problem set', 'assignment', due)]
const notes = [
  { id: 7, courseCode: 'CMSC 141', title: 'Pumping lemma', tags: [], updatedAt: '2026-03-01T00:00:00Z', excerpt: '' },
  { id: 9, courseCode: 'ARTS 1', title: 'Cubism', tags: [], updatedAt: '2026-03-01T00:00:00Z', excerpt: '' },
]
const card = { cardKey: 'k', noteId: 7, noteTitle: 'Pumping lemma', courseCode: 'CMSC 141', question: 'What does it show?', answer: 'Not regular', box: 1, dueAt: '2026-03-01T00:00:00Z' }

function setup(taskList: object[] = tasks, failSaves = false) {
  let exam = midterm
  let noteIds: number[] = []
  const plan = () => ({ task: exam, noteIds, cards: noteIds.length, dueCards: noteIds.length ? [card] : [], focusMinutes: 75, blocks: [{ startAt: '2026-03-04T11:00:00Z', minutes: 50 }] })
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/tasks/8' && init?.method === 'PUT') {
      exam = { ...midterm, dueAt: new Date(Date.now() + 9 * DAY).toISOString() }
      return Promise.resolve(Response.json(exam))
    }
    if (init?.method === 'PUT' && failSaves) return Promise.resolve(new Response(null, { status: 500 }))
    if (init?.method === 'PUT') noteIds = (JSON.parse(init.body as string) as { noteIds: number[] }).noteIds
    if (url.startsWith('/api/exams/8')) return Promise.resolve(Response.json(plan()))
    if (url.startsWith('/api/tasks')) return Promise.resolve(Response.json(taskList))
    if (url.startsWith('/api/notes')) return Promise.resolve(Response.json(notes))
    return Promise.resolve(Response.json([]))
  })
  vi.stubGlobal('fetch', fetchMock)
  const client = createQueryClient(false)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/exam']}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

const left = () => document.querySelector('.xleft')

afterEach(() => vi.unstubAllGlobals())

describe('ExamPage', () => {
  it('opens the next exam and reviews only the cards of the chosen notes', async () => {
    setup()
    // The first page load also fetches the page's chunk, which can take over a second on a busy PC.
    expect(await screen.findByText('days left', {}, { timeout: 15_000 })).toBeInTheDocument()
    expect(left()).toHaveTextContent('5days left')
    expect(screen.getByRole('button', { name: /Midterm/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/You have studied 1 h 15 m for it/)).toBeInTheDocument()
    expect(screen.getByText('19:00')).toBeInTheDocument()
    expect(screen.getByText('Tick the notes this exam covers to see their cards.')).toBeInTheDocument()

    expect(screen.queryByRole('checkbox', { name: 'Cubism (ARTS 1)' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Pumping lemma' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Review 1 card' }))
    expect(screen.getByText('What does it show?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Back to the exam plan' }))
    expect(await screen.findByRole('checkbox', { name: 'Pumping lemma' })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'answer-sheet/' })).toHaveFocus()
  })

  it('follows a change to the exam task', async () => {
    const client = setup()
    await waitFor(() => expect(left()).toHaveTextContent('5days left'))
    await fetch('/api/tasks/8', { method: 'PUT' })
    await client.invalidateQueries({ queryKey: keys.tasks })
    await waitFor(() => expect(left()).toHaveTextContent('9days left'))
  })

  it('unticks notes that could not be saved, even after two quick clicks', async () => {
    setup(tasks, true)
    await userEvent.click(await screen.findByRole('button', { name: 'Show notes from every course' }))
    const [lemma, cubism] = [screen.getByRole('checkbox', { name: 'Pumping lemma' }), screen.getByRole('checkbox', { name: 'Cubism (ARTS 1)' })]
    fireEvent.click(lemma)
    fireEvent.click(cubism)
    expect(await screen.findByText('Could not save the notes for this exam')).toBeInTheDocument()
    expect(lemma).not.toBeChecked()
    expect(cubism).not.toBeChecked()
  })

  it('says how to add an exam when there is none', async () => {
    setup([tasks[2]])
    expect(await screen.findByText('No exams on the horizon.')).toBeInTheDocument()
  })
})
