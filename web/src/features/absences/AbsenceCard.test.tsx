import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ToastProvider } from '../../components/ui'
import { AbsenceCard } from './AbsenceCard'

const summary = {
  courseCode: 'CMSC 141', percent: 20, classHours: 48, classHoursTyped: false, limitHours: 9.6, usedHours: 9, remainingHours: 0.6, status: 'near',
  absences: [{ id: 4, courseCode: 'CMSC 141', date: '2026-03-03', hours: 1.5, note: 'Flu' }],
}
const slot = { id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '13:00', endTime: '14:30', room: null, kind: 'lecture', startDate: null, endDate: null }

function setup(data: typeof summary | object = summary) {
  let current: object = data
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return Promise.resolve(Response.json({ id: 5 }, { status: 201 }))
    if (init?.method === 'PUT') return Promise.resolve(Response.json({ errors: { classHours: ['Class hours are out of range.'] } }, { status: 400 }))
    if (init?.method === 'DELETE') current = { ...data, absences: [] }
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (url === '/api/absences') return Promise.resolve(Response.json([current]))
    if (url === '/api/schedule') return Promise.resolve(Response.json([slot]))
    if (url === '/api/semester') return Promise.resolve(Response.json({ startDate: null, endDate: null }))
    return Promise.resolve(Response.json([]))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <AbsenceCard courseCode="CMSC 141" />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

const bodies = (fn: ReturnType<typeof setup>) => fn.mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(i!.body as string))

afterEach(() => vi.unstubAllGlobals())

it('shows what is left, and logs a missed class with the hours from the schedule', async () => {
  const fetchMock = setup()
  expect(await screen.findByRole('img', { name: '9 of 9.6 hours missed' })).toBeInTheDocument()
  expect(screen.getByText('0.6 h left')).toBeInTheDocument()
  expect(screen.getByText('Missing one more class passes the limit.')).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Date missed'), { target: { value: '2026-03-10' } }) // a Tuesday
  expect(await screen.findByDisplayValue('1.5')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Log it' }))
  expect(await screen.findByText('Absence logged')).toBeInTheDocument()
  expect(bodies(fetchMock)).toEqual([{ courseCode: 'CMSC 141', date: '2026-03-10', hours: 1.5, note: null }])
})

it('removes an absence and can undo it', async () => {
  const fetchMock = setup()
  await userEvent.click(await screen.findByRole('button', { name: 'Remove the absence on Tue 3 Mar' }))
  const undo = await screen.findByRole('button', { name: 'Undo' })
  await waitFor(() => expect(screen.getByRole('heading', { name: 'absences/' })).toHaveFocus()) // the focused row is gone
  await userEvent.click(undo)
  expect(bodies(fetchMock)).toEqual([{ courseCode: 'CMSC 141', date: '2026-03-03', hours: 1.5, note: 'Flu' }])
})

it('says what to set when there are no class hours', async () => {
  setup({ ...summary, classHours: null, limitHours: null, remainingHours: null, status: 'unknown', usedHours: 0, absences: [] })
  expect(await screen.findByText(/To see a limit, set the class times/)).toBeInTheDocument()
})

it('shows each error on its own field', async () => {
  setup()
  fireEvent.change(await screen.findByLabelText('Date missed'), { target: { value: '' } })
  await userEvent.click(screen.getByRole('button', { name: 'Log it' }))
  expect(screen.getByLabelText('Date missed')).toHaveAccessibleDescription('Choose a date.')

  await userEvent.click(screen.getByText('Change the limit'))
  await userEvent.type(screen.getByLabelText('Class hours this semester'), '5000')
  await userEvent.click(screen.getByRole('button', { name: 'Save limit' }))
  expect(await screen.findByText('Class hours are out of range.')).toBeInTheDocument()
  expect(screen.getByLabelText('Class hours this semester')).toBeInvalid()
  expect(screen.getByLabelText('Limit')).not.toBeInvalid()
})
