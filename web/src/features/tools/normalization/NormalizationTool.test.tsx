import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import NormalizationTool from './NormalizationTool'

/** What the API returns for the opening example. */
const analyzed = {
  closures: [
    { of: ['Street'], closure: ['Street'], steps: [] },
    { of: ['City'], closure: ['City'], steps: [] },
    { of: ['Zip'], closure: ['City', 'Zip'], steps: [{ dependency: { left: ['Zip'], right: ['City'] }, added: ['City'] }] },
  ],
  keys: [['Street', 'City'], ['Street', 'Zip']],
  prime: ['Street', 'City', 'Zip'],
  normalForm: '3NF',
  violation: { left: ['Zip'], right: ['City'] },
  synthesis: { relations: [['Street', 'City', 'Zip']], keyAdded: false },
  bcnf: {
    relations: [['City', 'Zip'], ['Street', 'Zip']],
    steps: [{ relation: ['Street', 'City', 'Zip'], violation: { left: ['Zip'], right: ['City'] }, first: ['City', 'Zip'], second: ['Street', 'Zip'] }],
    lost: [{ left: ['Street', 'City'], right: ['Zip'] }],
  },
}

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderTool = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <NormalizationTool />
    </QueryClientProvider>,
  )

beforeEach(() => {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(analyzed)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('NormalizationTool', () => {
  it('opens with a working example and shows every step', async () => {
    renderTool()
    expect(await screen.findByRole('row', { name: '{Zip}⁺ {City, Zip} Zip → City' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/theory/fd/analyze',
      expect.objectContaining({ body: JSON.stringify({ attributes: 'Street, City, Zip', dependencies: 'Street, City -> Zip\nZip -> City' }) }),
    )
    expect(screen.getByText('{Street, City}, {Street, Zip}')).toBeInTheDocument()
    expect(screen.getByText('3NF')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Lost dependencies: Street, City → Zip')
  })

  it('shows a field error from the API', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByText('3NF')
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ errors: { dependencies: ['Line 1: Q is not in the attribute list.'] } }, { status: 400 })),
    )
    const deps = screen.getByLabelText(/functional dependencies/i)
    await user.clear(deps)
    await user.type(deps, 'Q -> City')
    await user.click(screen.getByRole('button', { name: 'Analyze' }))
    expect(await screen.findByText('Line 1: Q is not in the attribute list.')).toBeInTheDocument()
  })
})
