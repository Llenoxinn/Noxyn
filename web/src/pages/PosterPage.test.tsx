import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { Sound } from '../lib/sound'
import { PosterPage } from './PosterPage'

const NOW = new Date('2026-03-10T02:00:00Z')

function mockApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const path = String(url).split('?')[0]
      let body: unknown = []
      if (path === '/api/semester') body = { startDate: '2026-01-19', endDate: '2026-05-24', name: '2nd Sem' }
      else if (path === '/api/schedule')
        body = [{ id: 1, courseCode: 'CMSC 141', dayOfWeek: 1, startTime: '09:00', endTime: '11:00', room: 'ICS', kind: 'lecture' }]
      else if (path === '/api/tasks')
        body = [{ id: 1, title: 'Quiz 1', details: null, courseCode: 'CMSC 141', type: 'quiz', priority: 'normal', dueAt: '2026-03-11T05:00:00Z', completedAt: null, createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z' }]
      else if (path === '/api/review/stats')
        body = { total: 18, byCourse: [{ courseCode: 'CMSC 141', due: 4 }], nextDueAt: null, boxes: [3, 4, 5, 2, 4], coming: [2, 1, 0] }
      else if (path === '/api/dojo/stats')
        body = { streak: 5, rungs: [{ category: 'web', solved: 3, total: 10, levels: [1, 2, 5] }], heatmap: [], platforms: [] }
      else if (path === '/api/focus/stats') body = { totalMinutes: 90, byCourse: [{ courseCode: 'CMSC 141', minutes: 90 }], byDay: [] }
      else if (path === '/api/focus') body = []
      else if (path === '/api/dojo/career/items') body = []
      return Promise.resolve(Response.json(body))
    }),
  )
}

function renderPoster(initialPath = '/poster') {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/poster" element={<PosterPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  Sound.on = false
  mockApi()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PosterPage', () => {
  it('switches poster kinds and updates the headline', async () => {
    const user = userEvent.setup()
    renderPoster()

    const head = await screen.findByLabelText('Headline')
    await waitFor(() => expect(head).toHaveValue('Week 8 of 18,\nstill standing.'))

    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(head).toHaveValue('18 cards.\n4 of them for good.')

    await user.click(screen.getByRole('button', { name: 'Focus' }))
    expect(head).toHaveValue('1 h 30 m.\nOne thing at a time.')
  })

  it('allows editing a custom headline', async () => {
    const user = userEvent.setup()
    renderPoster()

    const head = await screen.findByLabelText('Headline')
    await user.clear(head)
    await user.type(head, 'Custom semester poster')
    expect(head).toHaveValue('Custom semester poster')
  })

  it('toggling My name reveals and hides the name input', async () => {
    const user = userEvent.setup()
    renderPoster()

    expect(screen.queryByPlaceholderText('Name on the poster')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'My name' }))
    const nameInput = screen.getByPlaceholderText('Name on the poster')
    expect(nameInput).toBeInTheDocument()
    await user.type(nameInput, 'Dexter')
    expect(nameInput).toHaveValue('Dexter')

    await user.click(screen.getByRole('checkbox', { name: 'My name' }))
    expect(screen.queryByPlaceholderText('Name on the poster')).not.toBeInTheDocument()
  })

  it('switching PNG to PDF updates the Save button label', async () => {
    const user = userEvent.setup()
    renderPoster()

    expect(screen.getByRole('button', { name: 'Save PNG' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'PDF' }))
    expect(screen.getByRole('button', { name: 'Save PDF' })).toBeInTheDocument()
  })

  it('pre-selects Dojo when ?kind=dojo is in the URL', async () => {
    renderPoster('/poster?kind=dojo')

    const dojoButton = await screen.findByRole('button', { name: 'Dojo' })
    expect(dojoButton).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(screen.getByLabelText('Headline')).toHaveValue('5 days\non the mat.'))
  })
})
