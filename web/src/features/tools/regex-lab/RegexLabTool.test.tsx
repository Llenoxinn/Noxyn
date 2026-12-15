import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import RegexLabTool from './RegexLabTool'

vi.mock('../../notes/MermaidBlock', () => ({ MermaidBlock: ({ code }: { code: string }) => <pre>{code}</pre> }))

/** What the API returns for the regex "a". */
const compiled = {
  alphabet: ['a'],
  parsed: 'a',
  nfa: { start: 0, accept: 1, edges: [{ from: 0, symbol: 'a', to: 1 }] },
  dfa: [
    { members: [0], accepting: false, dead: false, next: [1] },
    { members: [1], accepting: true, dead: false, next: [2] },
    { members: [], accepting: false, dead: true, next: [2] },
  ],
  rounds: [[0, 1, 0], [0, 1, 2]],
  minimal: [
    { members: [0], accepting: false, dead: false, next: [1] },
    { members: [1], accepting: true, dead: false, next: [2] },
    { members: [2], accepting: false, dead: true, next: [2] },
  ],
}

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderTool = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <RegexLabTool />
    </QueryClientProvider>,
  )

beforeEach(() => {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(compiled)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('RegexLabTool', () => {
  it('opens with a working example and shows every stage', async () => {
    renderTool()
    const minimal = await screen.findByRole('table', { name: /minimal DFA/i })
    expect(fetchMock).toHaveBeenCalledWith('/api/theory/regex/compile', expect.objectContaining({ body: '{"regex":"(0|1)*01"}' }))
    expect(within(minimal).getByRole('row', { name: 'M1 {D1} accepting M2' })).toBeInTheDocument()
    expect(within(minimal).getByRole('row', { name: 'M2 {D2} dead M2' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: /NFA/ })).toBeInTheDocument()
    expect(screen.getByText('{D0, D2} {D1}')).toBeInTheDocument()
  })

  it('compiles the typed regex on Enter', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByRole('table', { name: /minimal DFA/i })
    const input = screen.getByLabelText('Regex')
    await user.clear(input)
    await user.type(input, 'a+{Enter}')
    expect(fetchMock).toHaveBeenLastCalledWith('/api/theory/regex/compile', expect.objectContaining({ body: '{"regex":"a+"}' }))
  })

  it('shows the API field error on the input', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ errors: { regex: ['Position 2: This ( is never closed.'] } }, { status: 400 })))
    renderTool()
    expect(await screen.findByText('Position 2: This ( is never closed.')).toBeInTheDocument()
    expect(screen.getByLabelText('Regex')).toBeInvalid()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('says so when the API cannot be reached', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    renderTool()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the API')
  })

  it('skips the diagram of a machine too large to read', async () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ members: [i], accepting: false, dead: false, next: [0] }))
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ ...compiled, dfa: many })))
    renderTool()
    expect(await screen.findByText(/31 states is too many to draw/)).toBeInTheDocument()
  })
})
