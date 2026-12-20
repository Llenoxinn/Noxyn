import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import TuringTool from './TuringTool'

/** What the API returns for a machine that accepts "a" in two steps. */
const ran = {
  status: 'accepted',
  reason: '',
  steps: 2,
  truncated: false,
  trace: [
    { state: 'q0', tape: 'a', head: 0 },
    { state: 'q1', tape: 'X', head: 1 },
    { state: 'qa', tape: 'X_', head: 1 },
  ],
  final: { state: 'qa', tape: 'X_', head: 1 },
}

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderTool = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <TuringTool />
    </QueryClientProvider>,
  )

beforeEach(() => {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(ran)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('TuringTool', () => {
  it('opens with the a^n b^n machine and starts at step 0', async () => {
    renderTool()
    expect(await screen.findByTestId('progress')).toHaveTextContent('Step 0 of 2, state q0')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(body).toMatchObject({ accept: 'qa', reject: 'qr', input: 'aabb' })
    expect(body.rules).toContain('q0, a -> q1, X, R')
  })

  it('steps, runs to the end and resets without another request', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByTestId('progress')
    await user.click(screen.getByRole('button', { name: 'Step' }))
    expect(screen.getByTestId('progress')).toHaveTextContent('Step 1 of 2, state q1')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(screen.getByTestId('progress')).toHaveTextContent('Step 2 of 2, state qa')
    expect(screen.getByTestId('progress')).toHaveTextContent('Accepted')
    expect(screen.getByRole('button', { name: 'Step' })).toHaveAttribute('aria-disabled', 'true')
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByTestId('progress')).toHaveTextContent('Step 0 of 2')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('says "stopped at the step limit" for a run that hit it', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ ...ran, status: 'step-limit', steps: 10000, truncated: true })))
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByTestId('progress')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(screen.getByText(/Stopped at the step limit/)).toBeInTheDocument()
    expect(screen.queryByText(/forever/i)).not.toBeInTheDocument()
  })

  it('shows a rule error with its line number', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByTestId('progress')
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ errors: { rules: ['Line 2: the move must be L, R or S.'] } }, { status: 400 })))
    const box = screen.getByLabelText(/^Rules/)
    await user.clear(box)
    await user.type(box, 'q0, a -> q0, a, Up')
    await user.click(screen.getByRole('button', { name: 'Load machine' }))
    expect(await screen.findByText('Line 2: the move must be L, R or S.')).toBeInTheDocument()
  })

  it('keeps focus on a button that reaches the end of a run', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByTestId('progress')
    const run = screen.getByRole('button', { name: 'Run' })
    run.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('progress')).toHaveTextContent('Step 2 of 2')
    expect(run).toHaveFocus()
    expect(run).not.toBeDisabled()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('progress')).toHaveTextContent('Step 2 of 2')
  })

  it('lets the keyboard reach the scrolling tape and trace', async () => {
    renderTool()
    await screen.findByTestId('progress')
    expect(screen.getByRole('region', { name: /^Tape/ })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('region', { name: 'Trace of configurations' })).toHaveAttribute('tabindex', '0')
  })

  it('shows the loading state, not the previous result, while a new run loads', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByTestId('progress')
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}))
    const box = screen.getByLabelText(/^Input/)
    await user.type(box, 'b')
    await user.click(screen.getByRole('button', { name: 'Load machine' }))
    expect(screen.queryByTestId('progress')).not.toBeInTheDocument()
  })
})
