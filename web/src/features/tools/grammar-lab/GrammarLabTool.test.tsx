import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import GrammarLabTool from './GrammarLabTool'

/** What the API returns for S -> AB, A -> a, B -> b on "ab". */
const parsed = {
  steps: ['Original', 'START', 'DEL', 'UNIT', 'TERM', 'BIN'].map((name) => ({
    name,
    start: 'S',
    rules: [{ left: 'S', right: ['A', 'B'] }, { left: 'A', right: ['a'] }, { left: 'B', right: ['b'] }],
  })),
  table: [[['A'], ['B']], [['S']]],
  accepted: true,
  tree: { symbol: 'S', children: [{ symbol: 'A', children: [{ symbol: 'a', children: [] }] }, { symbol: 'B', children: [{ symbol: 'b', children: [] }] }] },
}

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderTool = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <GrammarLabTool />
    </QueryClientProvider>,
  )

beforeEach(() => {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(parsed)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('GrammarLabTool', () => {
  it('opens with a working example and shows the steps, table and tree', async () => {
    renderTool()
    expect(await screen.findByRole('heading', { name: 'BIN' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/theory/grammar/parse', expect.objectContaining({ body: '{"grammar":"S -> aSb | ε","input":"aabb"}' }))
    const table = screen.getByRole('table', { name: /CYK/ })
    expect(within(table).getByRole('row', { name: '2 S' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Accepted')
    expect(screen.getByText('[S [A a] [B b]]')).toBeInTheDocument()
  })

  it('shows a grammar error from the API', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByRole('heading', { name: 'BIN' })
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ errors: { grammar: ['Line 1: B has no rules.'] } }, { status: 400 })))
    const box = screen.getByLabelText(/^Grammar/)
    await user.clear(box)
    await user.type(box, 'S -> aB')
    await user.click(screen.getByRole('button', { name: 'Parse' }))
    expect(await screen.findByText('Line 1: B has no rules.')).toBeInTheDocument()
  })
})
