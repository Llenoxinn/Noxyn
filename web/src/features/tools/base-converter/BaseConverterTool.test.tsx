import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 30000 })
import BaseConverterTool from './BaseConverterTool'

describe('BaseConverterTool', () => {
  it('shows -5 at 8 bits as 1111 1011 with steps', () => {
    render(<BaseConverterTool />)
    expect(screen.getByText('1111 1011')).toBeInTheDocument()
    expect(screen.getByText('0xFB')).toBeInTheDocument()
    expect(screen.getByText(/Add 1/)).toBeInTheDocument()
  })

  it('flags overflow and invalid digits', async () => {
    const user = userEvent.setup({ delay: null })
    render(<BaseConverterTool />)
    const input = screen.getByLabelText('Number')
    await user.clear(input)
    await user.type(input, '200')
    expect(screen.getByRole('alert')).toHaveTextContent(/does not fit in 8 bits/)
    await user.click(screen.getByRole('radio', { name: 'Binary (2)' }))
    await user.clear(input)
    await user.type(input, '12')
    expect(screen.getByRole('alert')).toHaveTextContent(/Not a valid base 2/)
  })
})
