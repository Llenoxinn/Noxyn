import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 30000 })
import DfaTool from './DfaTool'

describe('DfaTool', () => {
  it('steps through 0101 and accepts', async () => {
    const user = userEvent.setup({ delay: null })
    render(<DfaTool />)
    await user.click(screen.getByRole('button', { name: 'Step' }))
    expect(screen.getByText(/In q1, 3 symbol/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(screen.getByText('Accept')).toBeInTheDocument()
  })

  it('rejects 011 and resets', async () => {
    const user = userEvent.setup({ delay: null })
    render(<DfaTool />)
    const input = screen.getByLabelText('Input string')
    await user.clear(input)
    await user.type(input, '011')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(screen.getByText('Reject')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.queryByText('Reject')).not.toBeInTheDocument()
  })

  it('disables running and lists problems when a transition is missing', async () => {
    const user = userEvent.setup({ delay: null })
    render(<DfaTool />)
    await user.selectOptions(screen.getByLabelText('q1 on 1'), '')
    expect(screen.getByRole('alert', { name: 'Problems' })).toHaveTextContent('Missing transition: q1 on "1"')
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled()
  })
})
