import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { Course, Note, NoteSummary } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { NotePage } from '../../pages/NotePage'
import { NotesPage } from '../../pages/NotesPage'
import { NotesWorkspace } from './NotesWorkspace'

const courses: Course[] = [
  { code: 'CMSC 127', title: 'File Processing and Database Systems', type: 'Major', units: 3, credited: true },
  { code: 'CMSC 141', title: 'Automata and Language Theory', type: 'Major', units: 3, credited: true },
]

const summaries: NoteSummary[] = [
  {
    id: 1,
    courseCode: 'CMSC 127',
    title: 'Normalization: 1NF to BCNF',
    tags: ['db'],
    updatedAt: '2026-03-10T01:00:00Z',
    excerpt: 'Functional dependencies and keys.',
  },
  {
    id: 2,
    courseCode: 'CMSC 141',
    title: 'Pumping lemma',
    tags: [],
    updatedAt: '2026-03-09T01:00:00Z',
    excerpt: 'Pick s, split into xyz.',
  },
]

const noteDetails: Record<number, Note> = {
  1: {
    id: 1,
    courseCode: 'CMSC 127',
    title: 'Normalization: 1NF to BCNF',
    body: [
      'A table is in a normal form when its functional dependencies follow a rule.',
      '',
      'Q: When is a relation in BCNF?',
      'A: Every determinant is a superkey.',
      '',
      'Q: What does 2NF remove?',
      'A: Partial dependencies.',
    ].join('\n'),
    tags: ['db'],
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-10T01:00:00Z',
  },
  2: {
    id: 2,
    courseCode: 'CMSC 141',
    title: 'Pumping lemma',
    body: 'Pick s, split into xyz, pump until it leaves the language.',
    tags: [],
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-09T01:00:00Z',
  },
}

function stubApi({
  list = summaries,
  details = noteDetails,
  failList = false,
  onPostNote,
}: {
  list?: NoteSummary[]
  details?: Record<number, Note>
  failList?: boolean
  onPostNote?: (body: unknown) => Note
} = {}) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (url === '/api/courses') return Promise.resolve(Response.json(courses))
    if (url === '/api/notes' && method === 'GET') {
      if (failList) return Promise.resolve(new Response('down', { status: 500 }))
      return Promise.resolve(Response.json(list))
    }
    if (url === '/api/notes' && method === 'POST') {
      const created = onPostNote?.(JSON.parse(init?.body as string)) ?? {
        id: 99,
        courseCode: 'CMSC 127',
        title: 'Untitled note',
        body: '',
        tags: [],
        createdAt: '2026-03-10T02:00:00Z',
        updatedAt: '2026-03-10T02:00:00Z',
      }
      details[created.id] = created
      return Promise.resolve(Response.json(created))
    }
    const backlinksMatch = /^\/api\/notes\/(\d+)\/backlinks$/.exec(url)
    if (backlinksMatch) return Promise.resolve(Response.json([]))
    const noteMatch = /^\/api\/notes\/(\d+)$/.exec(url)
    if (noteMatch && method === 'GET') {
      const found = details[Number(noteMatch[1])]
      return Promise.resolve(found ? Response.json(found) : new Response(null, { status: 404 }))
    }
    return Promise.resolve(Response.json({}))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderWorkspace(initialEntries: string[] = ['/notes'], element: ReactNode = <NotesWorkspace />) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={initialEntries}>
        <ToastProvider>{element}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderRoutes(initialEntries: string[]) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={initialEntries}>
        <ToastProvider>
          <Routes>
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/notes/:id" element={<NotePage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('NotesWorkspace', () => {
  it('shows the empty notes state and creates a note into edit mode via the Dialog', async () => {
    const user = userEvent.setup()
    stubApi({ list: [] })
    renderRoutes(['/notes'])

    expect(await screen.findByRole('heading', { name: 'A blank page. Dangerous.' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New note' }))

    const dialog = screen.getByRole('dialog', { name: 'New note' })
    await user.selectOptions(within(dialog).getByLabelText('Course'), 'CMSC 141')
    await user.click(within(dialog).getByRole('button', { name: 'Create note' }))

    expect(await screen.findByLabelText('Note body (Markdown)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done editing' })).toBeInTheDocument()
  })

  it('shows the asleep state when loading notes fails', async () => {
    stubApi({ failList: true })
    renderWorkspace()
    expect(await screen.findByRole('heading', { name: 'Noxyn is asleep.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('renders the 3-column workspace, switches notes, and flips the inline card', async () => {
    const user = userEvent.setup()
    stubApi()
    renderWorkspace()

    const nav = await screen.findByRole('navigation', { name: 'Notes' })
    const firstBtn = within(nav).getByRole('button', { name: /Normalization: 1NF to BCNF/ })
    const secondBtn = within(nav).getByRole('button', { name: /Pumping lemma/ })
    expect(firstBtn).toHaveAttribute('aria-current', 'true')

    expect(await screen.findByText('cmsc-127/')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Normalization: 1NF to BCNF' })).toBeInTheDocument()
    expect(screen.getByText('A table is in a normal form when its functional dependencies follow a rule.')).toBeInTheDocument()

    // Inline .flipc card toggles .on and turns over
    const flip = screen.getByRole('button', { name: /2 cards in this note/ })
    expect(flip).not.toHaveClass('on')
    expect(flip).toHaveTextContent('When is a relation in BCNF?')
    await user.click(flip)
    expect(flip).toHaveClass('on')
    expect(flip).toHaveTextContent('Every determinant is a superkey.')
    expect(flip).toHaveTextContent('tap to turn it back')

    // Aside tools render
    expect(screen.getByRole('button', { name: /0 sources/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'make-a-card/' })).toBeInTheDocument()

    // Switch to second note in rail
    await user.click(secondBtn)
    await waitFor(() => expect(secondBtn).toHaveAttribute('aria-current', 'true'))
    expect(screen.getByText('cmsc-141/')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Pumping lemma' })).toBeInTheDocument()
    expect(screen.getByText('Pick s, split into xyz, pump until it leaves the language.')).toBeInTheDocument()
    expect(document.querySelector('.flipc')).toBeNull()
  })

  it('toggles into NoteEditor on Edit, disables MakeACard while editing, and re-enables after', async () => {
    const user = userEvent.setup()
    stubApi()
    renderWorkspace(['/notes'])

    await screen.findByRole('heading', { name: 'Normalization: 1NF to BCNF' })
    expect(screen.getByRole('button', { name: 'Drop it in' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Note body (Markdown)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Drop it in' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Done editing' }))
    expect(screen.queryByLabelText('Note body (Markdown)')).toBeNull()
    expect(screen.getByRole('button', { name: 'Drop it in' })).toBeEnabled()
    expect(screen.getByRole('heading', { name: 'Normalization: 1NF to BCNF' })).toBeInTheDocument()
  })

  it('opens in edit mode when ?edit=1 is in the URL', async () => {
    stubApi()
    renderRoutes(['/notes/1?edit=1'])
    expect(await screen.findByLabelText('Note body (Markdown)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done editing' })).toBeInTheDocument()
  })

  it('renders 404 state for missing note id or invalid NotePage param', async () => {
    stubApi()
    const { unmount } = renderRoutes(['/notes/999'])
    expect(await screen.findByRole('heading', { name: 'This page cut class.' })).toBeInTheDocument()
    unmount()

    renderRoutes(['/notes/not-a-number'])
    expect(await screen.findByRole('heading', { name: 'This page cut class.' })).toBeInTheDocument()
  })

  it('shows cardProblems when a note has unreadable review blocks', async () => {
    stubApi({
      details: {
        ...noteDetails,
        1: {
          ...noteDetails[1],
          cardProblems: [{ line: 12, problem: 'Missing solution section.' }],
        },
      },
    })
    renderWorkspace(['/notes'])
    expect(await screen.findByText('1 review block could not be read')).toBeInTheDocument()
    expect(screen.getByText('Line 12: Missing solution section.')).toBeInTheDocument()
  })

  it('updates the URL when switching notes in the rail so links back still work', async () => {
    const user = userEvent.setup()
    stubApi()
    renderRoutes(['/notes/1'])

    await screen.findByRole('heading', { name: 'Normalization: 1NF to BCNF' })
    const nav = screen.getByRole('navigation', { name: 'Notes' })
    await user.click(within(nav).getByRole('button', { name: /Pumping lemma/ }))
    expect(await screen.findByRole('heading', { name: 'Pumping lemma' })).toBeInTheDocument()
    await user.click(within(nav).getByRole('button', { name: /Normalization: 1NF to BCNF/ }))
    expect(await screen.findByRole('heading', { name: 'Normalization: 1NF to BCNF' })).toBeInTheDocument()
  })
})
