import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { Course, Note } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { findWikiQuery, parseTags, relativeSaved, suggestTitles } from './editorUtils'
import { NoteEditor } from './NoteEditor'

const courses: Course[] = [
  { code: 'CMSC 127', title: 'Databases', type: 'Major', units: 3, credited: true },
  { code: 'MATH 10', title: 'Math', type: 'GE', units: 3, credited: true },
]
const note: Note = { id: 7, courseCode: 'CMSC 127', title: 'Joins', body: 'hello', tags: ['sql'], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }

function setup(response: () => Response = () => Response.json(note), notes: { id: number; title: string }[] = []) {
  const fetchMock = vi.fn(() => Promise.resolve(response()))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <NoteEditor note={note} courses={courses} notes={notes} />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('NoteEditor', () => {
  it('shows Unsaved changes after typing and saves with Ctrl+S via PUT', async () => {
    const user = userEvent.setup()
    const fetchMock = setup()
    expect(screen.getByRole('status')).toHaveTextContent('Saved')

    await user.type(screen.getByLabelText('Note body (Markdown)'), ' world')
    expect(screen.getByRole('status')).toHaveTextContent('Unsaved changes')

    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Saved · \d+s ago/))

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/notes/7')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({ courseCode: 'CMSC 127', title: 'Joins', body: 'hello world', tags: ['sql'] })
  })

  it('shows an error state when saving fails', async () => {
    const user = userEvent.setup()
    setup(() => new Response('boom', { status: 500 }))
    await user.type(screen.getByLabelText('Note body (Markdown)'), '!')
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Could not save|boom|500/i))
  })

  it('refuses to save an empty title', async () => {
    const user = userEvent.setup()
    const fetchMock = setup()
    await user.clear(screen.getByLabelText('Title'))
    await user.keyboard('{Control>}s{/Control}')
    expect(screen.getByRole('status')).toHaveTextContent('Give the note a title')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('inserts two spaces on Tab', async () => {
    const user = userEvent.setup()
    setup()
    const box = screen.getByLabelText('Note body (Markdown)') as HTMLTextAreaElement
    await user.click(box)
    await user.keyboard('{Tab}')
    expect(box.value).toBe('hello  ')
  })
})

describe('wiki-link autocomplete', () => {
  const others = [
    { id: 1, title: "Two's complement" },
    { id: 2, title: 'Twos table' },
    { id: 3, title: 'Normal forms' },
    { id: 7, title: 'Joins' },
  ]
  const typeAfterBracket = async (text: string) => {
    const user = userEvent.setup()
    setup(undefined, others)
    const box = screen.getByLabelText('Note body (Markdown)') as HTMLTextAreaElement
    await user.clear(box)
    await user.type(box, text.replaceAll('[', '[[')) // user-event reads [[ as one literal [
    return { user, box }
  }

  // Scoped to the listbox: the course <select> has options too.
  const suggestions = () => within(screen.getByRole('listbox', { name: 'Linkable notes' })).getAllByRole('option')

  it('opens a listbox after [[ with combobox semantics and filters by what is typed', async () => {
    const { box } = await typeAfterBracket('see [[tw')
    expect(box).toHaveAttribute('role', 'combobox')
    expect(box).toHaveAttribute('aria-expanded', 'true')
    const options = suggestions()
    expect(options.map((o) => o.textContent)).toEqual(["Two's complement", 'Twos table'])
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(box).toHaveAttribute('aria-activedescendant', options[0].id)
  })

  it('does not suggest the note itself and stays closed without [[', async () => {
    const { box } = await typeAfterBracket('jo')
    expect(box).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('moves with the arrow keys and inserts [[Title]] on Enter', async () => {
    const { user, box } = await typeAfterBracket('see [[tw')
    await user.keyboard('{ArrowDown}')
    expect(suggestions()[1]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Enter}')
    expect(box.value).toBe('see [[Twos table]]')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('inserts on Tab instead of indenting', async () => {
    const { user, box } = await typeAfterBracket('[[nor')
    await user.keyboard('{Tab}')
    expect(box.value).toBe('[[Normal forms]]')
  })

  it('closes on Escape without changing the text', async () => {
    const { user, box } = await typeAfterBracket('[[tw')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(box.value).toBe('[[tw')
  })

  it('inserts on click', async () => {
    const { user, box } = await typeAfterBracket('[[nor')
    await user.click(screen.getByRole('option', { name: 'Normal forms' }))
    expect(box.value).toBe('[[Normal forms]]')
  })
})

describe('helpers', () => {
  it('finds the open [[ query before the caret', () => {
    expect(findWikiQuery('a [[tw', 6)).toEqual({ start: 4, query: 'tw' })
    expect(findWikiQuery('a [[done]] x', 12)).toBeNull()
    expect(findWikiQuery('[[a\nb', 5)).toBeNull()
  })
  it('suggests prefix matches first and excludes a title', () => {
    expect(suggestTitles(['Binary', 'Tree binary', 'Self'], 'bin', 'self')).toEqual(['Binary', 'Tree binary'])
  })
  it('parses tags', () => expect(parseTags(' a, b ,,a')).toEqual(['a', 'b']))
  it('formats relative time', () => {
    expect(relativeSaved(0, 2000)).toBe('2s ago')
    expect(relativeSaved(0, 125000)).toBe('2m ago')
  })
})
