import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, keys } from '../../api/hooks'
import type { Semester } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { SemesterPanel } from './SemesterPanel'

let puts: unknown[] = []
let rejection: Record<string, string[]> | null = null
let current: Semester = { startDate: '2026-01-26', endDate: '2026-05-29' }

function setup(semester: Semester = { startDate: '2026-01-26', endDate: '2026-05-29' }) {
  puts = []
  rejection = null
  current = semester
  const qc = createQueryClient(false)
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(init.body as string)
        puts.push({ url, body })
        if (rejection) return Promise.resolve(Response.json({ errors: rejection }, { status: 400 }))
        return Promise.resolve(Response.json(body))
      }
      return Promise.resolve(Response.json(url === '/api/schedule' ? [] : current))
    }),
  )
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <SemesterPanel />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return qc
}

afterEach(() => vi.unstubAllGlobals())

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
/** A date field reads as words until it is focused, then it is the browser's date picker. */
function pickDate(name: string, value: string) {
  fireEvent.focus(field(name))
  fireEvent.change(field(name), { target: { value } })
  fireEvent.blur(field(name))
}
const saveButton = () => screen.getByRole('button', { name: 'Save semester' })

describe('SemesterPanel', () => {
  it('shows the saved semester and saves a new last day, sending all three', async () => {
    const user = userEvent.setup()
    setup()
    expect(await screen.findByDisplayValue('Mon 26 Jan 2026')).toBeInTheDocument()
    pickDate('Ends', '2026-06-05')
    expect(field('Ends').value).toBe('Fri 5 Jun 2026')
    await user.click(saveButton())
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: '2026-01-26', endDate: '2026-06-05', name: null } }]))
    expect(await screen.findByText('Semester saved')).toBeInTheDocument()
    expect(screen.getAllByText('19 weeks')).toHaveLength(2) // under Ends, and on the slip
  })

  it('saves a new name, and sends a saved one back so it is not wiped', async () => {
    const user = userEvent.setup()
    setup({ startDate: '2026-01-26', endDate: '2026-05-29', name: '2nd Sem' })
    await screen.findByDisplayValue('2nd Sem')
    await user.click(saveButton())
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: '2026-01-26', endDate: '2026-05-29', name: '2nd Sem' } }]))
    await user.clear(field('Name'))
    await user.type(field('Name'), '  Summer  ')
    await user.click(saveButton())
    await waitFor(() => expect(puts.at(-1)).toMatchObject({ body: { name: 'Summer' } }))
  })

  it('an empty field saves as no date', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    pickDate('Starts', '')
    await user.click(saveButton())
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: null, endDate: '2026-05-29', name: null } }]))
  })

  it('rejects a last day before the first without calling the API', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    pickDate('Ends', '2026-01-01')
    await user.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('The last day must be on or after the first.')
    expect(field('Ends')).toHaveAttribute('aria-invalid', 'true')
    expect(puts).toHaveLength(0)
  })

  it('shows a field error from the API under its own field', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    rejection = { name: ['Name must be 80 characters or fewer.'], '$.startDate': ['Not a date.'] }
    await user.click(saveButton())
    expect(await screen.findByText('Name must be 80 characters or fewer.')).toBeInTheDocument()
    expect(field('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Starts')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Not a date.')).toBeInTheDocument()
    expect(field('Ends')).not.toHaveAttribute('aria-invalid', 'true')
    await user.type(field('Name'), 'x')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps an error that belongs to no field under the last day', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    rejection = { '': ['The semester could not be saved.'] }
    await user.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('The semester could not be saved.')
    expect(field('Ends')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Name')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('draws a week for each week of the semester', async () => {
    setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    expect(screen.getByRole('list', { name: /18 weeks|of 18/ }).children).toHaveLength(18)
  })

  it('shows the new dates when the saved semester changes, e.g. after a restore', async () => {
    const qc = setup()
    await screen.findByDisplayValue('Mon 26 Jan 2026')
    current = { startDate: '2026-02-02', endDate: '2026-06-05' }
    await qc.invalidateQueries({ queryKey: keys.semester })
    expect(await screen.findByDisplayValue('Mon 2 Feb 2026')).toBeInTheDocument()
    expect(field('Ends').value).toBe('Fri 5 Jun 2026')
  })
})
