import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, keys } from '../../api/hooks'
import type { Semester } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { SemesterPanel } from './SemesterPanel'

let puts: unknown[] = []
let current: Semester = { startDate: '2026-01-26', endDate: '2026-05-29' }

function setup(semester: Semester = { startDate: '2026-01-26', endDate: '2026-05-29' }) {
  puts = []
  current = semester
  const qc = createQueryClient(false)
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(init.body as string)
        puts.push({ url, body })
        return Promise.resolve(Response.json(body))
      }
      return Promise.resolve(Response.json(current))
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

describe('SemesterPanel', () => {
  it('shows the saved semester and saves a new last day', async () => {
    const user = userEvent.setup()
    setup()
    expect(await screen.findByDisplayValue('2026-01-26')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-06-05' } })
    await user.click(screen.getByRole('button', { name: 'Save semester' }))
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: '2026-01-26', endDate: '2026-06-05' } }]))
    expect(await screen.findByText('Semester saved')).toBeInTheDocument()
  })

  it('saving sends the saved name back, so it is not wiped', async () => {
    const user = userEvent.setup()
    setup({ startDate: '2026-01-26', endDate: '2026-05-29', name: '2nd Sem' })
    await screen.findByDisplayValue('2026-01-26')
    await user.click(screen.getByRole('button', { name: 'Save semester' }))
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: '2026-01-26', endDate: '2026-05-29', name: '2nd Sem' } }]))
  })

  it('an empty field saves as no date', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('2026-01-26')
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Save semester' }))
    await waitFor(() => expect(puts).toEqual([{ url: '/api/semester', body: { startDate: null, endDate: '2026-05-29' } }]))
  })

  it('rejects a last day before the first without calling the API', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByDisplayValue('2026-01-26')
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-01-01' } })
    await user.click(screen.getByRole('button', { name: 'Save semester' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The last day must be on or after the first.')
    expect(screen.getByLabelText('Last day')).toHaveAttribute('aria-invalid', 'true')
    expect(puts).toHaveLength(0)
  })

  it('shows the new dates when the saved semester changes, e.g. after a restore', async () => {
    const qc = setup()
    await screen.findByDisplayValue('2026-01-26')
    current = { startDate: '2026-02-02', endDate: '2026-06-05' }
    await qc.invalidateQueries({ queryKey: keys.semester })
    expect(await screen.findByDisplayValue('2026-02-02')).toBeInTheDocument()
    expect(screen.getByLabelText('Last day')).toHaveValue('2026-06-05')
  })
})
