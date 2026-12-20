import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import { KeysPracticeTool, RegexPracticeTool } from './PracticeTool'

vi.mock('../../notes/MermaidBlock', () => ({ MermaidBlock: ({ code }: { code: string }) => <pre>{code}</pre> }))

const regexExercise = {
  kind: 'regex', seed: 42, alphabet: ['a', 'b'], attributes: null, dependencies: null,
  states: [
    { members: [0], accepting: false, dead: false, next: [1, 2] },
    { members: [1], accepting: true, dead: false, next: [2, 2] },
    { members: [2], accepting: false, dead: true, next: [2, 2] },
  ],
}
const keysExercise = {
  kind: 'keys', seed: 42, alphabet: null, states: null,
  attributes: ['A', 'B', 'C', 'D'], dependencies: [{ left: ['A'], right: ['B'] }],
}

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderWith = (ui: React.ReactNode) => render(<QueryClientProvider client={createQueryClient(false)}>{ui}</QueryClientProvider>)

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('PracticeTool', () => {
  it('shows a regex exercise and the counterexample for a wrong answer', async () => {
    const user = userEvent.setup({ delay: null })
    fetchMock.mockImplementation((url) =>
      Promise.resolve(url.endsWith('/new')
        ? Response.json(regexExercise)
        : Response.json({ correct: false, counterexample: 'a', acceptedBy: 'expected', wrong: null, missing: null })),
    )
    renderWith(<RegexPracticeTool />)
    expect(await screen.findByRole('row', { name: 'M1 accepting M2 M2' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Regex/), 'b{Enter}')
    expect(await screen.findByRole('status')).toHaveTextContent('The DFA accepts a, but your regex rejects it.')
    const check = fetchMock.mock.calls.find(([url]) => url.endsWith('/check'))!
    expect(JSON.parse(check[1].body as string)).toMatchObject({ kind: 'regex', answer: 'b' })
  })

  it('has the status region mounted before any result, so it is announced', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(keysExercise)))
    renderWith(<KeysPracticeTool />)
    await screen.findByText('A → B')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('opens the exercise for a typed seed', async () => {
    const user = userEvent.setup({ delay: null })
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(keysExercise)))
    renderWith(<KeysPracticeTool />)
    expect(await screen.findByText('A → B')).toBeInTheDocument()
    const seed = screen.getByLabelText(/^Seed/)
    await user.clear(seed)
    await user.type(seed, '42')
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(fetchMock).toHaveBeenLastCalledWith('/api/theory/practice/new', expect.objectContaining({ body: '{"kind":"keys","seed":42}' }))
  })

  it.each(['0', '1.5', '', '3000000000', 'abc'])('rejects the seed "%s" with a field error and no request', async (text) => {
    const user = userEvent.setup({ delay: null })
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(keysExercise)))
    renderWith(<KeysPracticeTool />)
    await screen.findByText('A → B')
    const calls = fetchMock.mock.calls.length
    const seed = screen.getByLabelText(/^Seed/)
    await user.clear(seed)
    if (text) await user.type(seed, text)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByText('Use a whole number from 1 to 2147483647.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.length).toBe(calls)
  })

  it('accepts the largest seed', async () => {
    const user = userEvent.setup({ delay: null })
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(keysExercise)))
    renderWith(<KeysPracticeTool />)
    await screen.findByText('A → B')
    const seed = screen.getByLabelText(/^Seed/)
    await user.clear(seed)
    await user.type(seed, '2147483647')
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(fetchMock).toHaveBeenLastCalledWith('/api/theory/practice/new', expect.objectContaining({ body: '{"kind":"keys","seed":2147483647}' }))
    expect(screen.queryByText('Use a whole number from 1 to 2147483647.')).not.toBeInTheDocument()
  })
})
