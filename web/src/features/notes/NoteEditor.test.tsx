import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { Course, Note } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { parseTags, relativeSaved } from './editorUtils'
import { NoteEditor } from './NoteEditor'

const courses: Course[] = [
  { code: 'CMSC 127', title: 'Databases', type: 'Major', units: 3, credited: true },
  { code: 'MATH 10', title: 'Math', type: 'GE', units: 3, credited: true },
]
const note: Note = { id: 7, courseCode: 'CMSC 127', title: 'Joins', body: 'hello', tags: ['sql'], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }

function setup(response: () => Response = () => Response.json(note)) {
  const fetchMock = vi.fn(() => Promise.resolve(response()))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <NoteEditor note={note} courses={courses} />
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

describe('helpers', () => {
  it('parses tags', () => expect(parseTags(' a, b ,,a')).toEqual(['a', 'b']))
  it('formats relative time', () => {
    expect(relativeSaved(0, 2000)).toBe('2s ago')
    expect(relativeSaved(0, 125000)).toBe('2m ago')
  })
})
