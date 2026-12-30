import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { Note, NoteSummary } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { MakeACard } from './MakeACard'
import { SourceStack } from './SourceStack'

const baseNote: Note = {
  id: 12,
  courseCode: 'CMSC 127',
  title: 'Normalization: 1NF to BCNF',
  body: [
    'Functional dependencies determine keys.',
    '',
    'See [Database normalization](https://www.en.wikipedia.org/wiki/Database_normalization)',
    'Duplicate [Same link](https://www.en.wikipedia.org/wiki/Database_normalization)',
    'Also [Postgres docs](https://postgresql.org/docs)',
    '',
    '```md',
    '[Ignored in fence](https://ignored.example.com)',
    '```',
  ].join('\n'),
  tags: ['sql'],
  createdAt: '2026-03-01T00:00:00Z',
  updatedAt: '2026-03-10T00:00:00Z',
}

function renderWithProviders(ui: ReactNode) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>{ui}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('SourceStack', () => {
  it('handles 0 sources without crashing', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json([]))))
    const emptyNote: Note = { ...baseNote, id: 1, body: 'Plain note without links.' }
    renderWithProviders(<SourceStack note={emptyNote} />)

    const head = await screen.findByRole('button', { name: /0 sources/ })
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('none linked yet')).toBeInTheDocument()

    await user.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(document.querySelector('.src-body')).toBeNull()
  })

  it('combines backlinks and external links, cycles sources, and keeps focus', async () => {
    const user = userEvent.setup()
    const playSpy = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    const backlinks: NoteSummary[] = [
      {
        id: 5,
        courseCode: 'CMSC 127',
        title: 'ER diagrams',
        tags: [],
        updatedAt: '2026-03-09T00:00:00Z',
        excerpt: 'Weak entities borrow a key.',
      },
      {
        id: 6,
        courseCode: 'CMSC 141',
        title: 'Relations',
        tags: [],
        updatedAt: '2026-03-09T00:00:00Z',
        excerpt: 'Set of tuples.',
      },
      {
        id: 7,
        courseCode: 'MATH 10',
        title: 'Logic sets',
        tags: [],
        updatedAt: '2026-03-09T00:00:00Z',
        excerpt: 'Predicate logic.',
      },
    ]
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json(backlinks))))

    renderWithProviders(<SourceStack note={baseNote} />)

    const head = await screen.findByRole('button', { name: /5 sources/ })
    expect(screen.getByText('three of your notes, two pages')).toBeInTheDocument()
    // At most 4 tiles are stacked in .src-tiles
    expect(document.querySelectorAll('.src-tile')).toHaveLength(4)

    await user.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('1 of 5')).toBeInTheDocument()
    expect(screen.getByText('ER diagrams')).toBeInTheDocument()
    expect(screen.getByText('your note')).toBeInTheDocument()
    const noteLink = screen.getByRole('link', { name: 'Open' })
    expect(noteLink).toHaveAttribute('href', '/notes/5')

    // Cycle backwards from index 0 -> wraps to index 4 (Postgres docs)
    const prevBtn = screen.getByRole('button', { name: 'Previous' })
    await user.click(prevBtn)
    expect(playSpy).toHaveBeenCalledWith('tick')
    expect(document.activeElement).toBe(prevBtn)
    expect(screen.getByText('5 of 5')).toBeInTheDocument()
    expect(screen.getByText('Postgres docs')).toBeInTheDocument()
    expect(screen.getByText('postgresql.org')).toBeInTheDocument()
    const extLink = screen.getByRole('link', { name: 'Open' })
    expect(extLink).toHaveAttribute('href', 'https://postgresql.org/docs')
    expect(extLink).toHaveAttribute('target', '_blank')
    expect(extLink).toHaveAttribute('rel', 'noopener noreferrer')

    // Cycle backward once more to Wikipedia link (www. stripped)
    await user.click(prevBtn)
    expect(screen.getByText('4 of 5')).toBeInTheDocument()
    expect(screen.getByText('Database normalization')).toBeInTheDocument()
    expect(screen.getByText('en.wikipedia.org')).toBeInTheDocument()

    // Next wraps forward from 4 -> 5
    const nextBtn = screen.getByRole('button', { name: 'Next' })
    await user.click(nextBtn)
    expect(document.activeElement).toBe(nextBtn)
    expect(screen.getByText('5 of 5')).toBeInTheDocument()
  })
})

describe('MakeACard', () => {
  it('guards against empty front or back and plays Sound.no', async () => {
    const user = userEvent.setup()
    const playSpy = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<MakeACard note={baseNote} />)
    await user.type(screen.getByLabelText('Question'), 'What is BCNF?')
    await user.click(screen.getByRole('button', { name: 'Drop it in' }))

    expect(playSpy).toHaveBeenCalledWith('no')
    expect(await screen.findByText('A card needs both sides.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('appends Q:/A: to non-empty note body, clears inputs, and toasts', async () => {
    const user = userEvent.setup()
    const playSpy = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    const fetchMock = vi.fn(() => Promise.resolve(Response.json(baseNote)))
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<MakeACard note={baseNote} />)
    const qInput = screen.getByLabelText('Question') as HTMLTextAreaElement
    const aInput = screen.getByLabelText('Answer') as HTMLTextAreaElement
    await user.type(qInput, 'When is a relation in BCNF?')
    await user.type(aInput, 'Every determinant is a superkey.')
    await user.click(screen.getByRole('button', { name: 'Drop it in' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/notes/12')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({
      courseCode: 'CMSC 127',
      title: 'Normalization: 1NF to BCNF',
      body: `${baseNote.body}\n\nQ: When is a relation in BCNF?\nA: Every determinant is a superkey.`,
      tags: ['sql'],
    })

    expect(qInput.value).toBe('')
    expect(aInput.value).toBe('')
    expect(playSpy).toHaveBeenCalledWith('flip')
    expect(await screen.findByText('In box 1. Back tomorrow.')).toBeInTheDocument()
  })

  it('shows a danger slip when saving fails', async () => {
    const user = userEvent.setup()
    const playSpy = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('boom', { status: 500 }))))

    renderWithProviders(<MakeACard note={{ ...baseNote, body: '' }} />)
    await user.type(screen.getByLabelText('Question'), 'Q1')
    await user.type(screen.getByLabelText('Answer'), 'A1')
    await user.click(screen.getByRole('button', { name: 'Drop it in' }))

    expect(await screen.findByText('That did not save')).toBeInTheDocument()
    expect(playSpy).toHaveBeenCalledWith('no')
  })
})
