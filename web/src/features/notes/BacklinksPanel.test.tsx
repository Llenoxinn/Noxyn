import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { BacklinksPanel } from './BacklinksPanel'

function setup(body: unknown) {
  const fetchMock = vi.fn(() => Promise.resolve(Response.json(body)))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <BacklinksPanel noteId={4} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('BacklinksPanel', () => {
  it('lists linking notes as links to them', async () => {
    const fetchMock = setup([{ id: 9, courseCode: 'MATH 10', title: 'Binary arithmetic', tags: [], updatedAt: '2026-01-01T00:00:00Z', excerpt: '' }])
    const link = await screen.findByRole('link', { name: /Binary arithmetic/ })
    expect(link).toHaveAttribute('href', '/notes/9')
    expect(screen.getByRole('heading', { name: 'Linked from' })).toBeInTheDocument()
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('/api/notes/4/backlinks')
  })

  it('shows an empty message when nothing links here', async () => {
    setup([])
    expect(await screen.findByText(/No notes link here yet/)).toBeInTheDocument()
  })
})
