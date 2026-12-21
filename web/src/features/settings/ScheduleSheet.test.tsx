import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ScheduleSheet } from './ScheduleSheet'

const courses = [{ code: 'CMSC 141', title: 'x', type: 'Major', units: 3, credited: true }]

function stubFetch(postResponse?: Response) {
  const fn = vi.fn((_url: string, init?: { method?: string }) => {
    if (init?.method === 'POST' && postResponse) return Promise.resolve(postResponse.clone())
    return Promise.resolve(Response.json(courses))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderSheet() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ScheduleSheet open slot={null} onClose={() => {}} />
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('ScheduleSheet', () => {
  it('shows client-side errors and posts nothing when invalid', async () => {
    const fetchMock = stubFetch()
    const user = userEvent.setup()
    renderSheet()
    await user.click(screen.getByRole('button', { name: 'Add class' }))
    expect(await screen.findByText('Choose a course.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('rejects end before start', async () => {
    stubFetch()
    const user = userEvent.setup()
    renderSheet()
    await screen.findByRole('option', { name: 'CMSC 141' })
    await user.selectOptions(screen.getByLabelText('Course'), 'CMSC 141')
    await user.clear(screen.getByLabelText('End'))
    await user.type(screen.getByLabelText('End'), '07:00')
    await user.click(screen.getByRole('button', { name: 'Add class' }))
    expect(await screen.findByText('End time must be after the start time.')).toBeInTheDocument()
  })

  it('shows API validation problems on the field', async () => {
    stubFetch(Response.json({ errors: { EndTime: ['EndTime must be after StartTime.'] } }, { status: 400 }))
    const user = userEvent.setup()
    renderSheet()
    await screen.findByRole('option', { name: 'CMSC 141' })
    await user.selectOptions(screen.getByLabelText('Course'), 'CMSC 141')
    await user.click(screen.getByRole('button', { name: 'Add class' }))
    expect(await screen.findByText('EndTime must be after StartTime.')).toBeInTheDocument()
  })

  it('ties the optional-dates note to both date fields', async () => {
    stubFetch()
    renderSheet()
    const note = screen.getByText(/Leave empty to use the semester/)
    expect(note.id).toBeTruthy()
    expect(screen.getByLabelText('First class').getAttribute('aria-describedby')).toContain(note.id)
    expect(screen.getByLabelText('Last class').getAttribute('aria-describedby')).toContain(note.id)
  })
})
