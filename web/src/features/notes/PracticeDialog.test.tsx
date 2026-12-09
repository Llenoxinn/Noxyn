import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PracticeButton } from './PracticeDialog'

describe('PracticeButton', () => {
  it('renders nothing when there are no cards', () => {
    const { container } = render(<PracticeButton markdown="plain notes" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('runs a session and shows the score', async () => {
    const user = userEvent.setup()
    render(<PracticeButton markdown={'Q: one\nA: 1\n\nQ: two\nA: 2'} />)
    await user.click(screen.getByRole('button', { name: 'Practice (2)' }))

    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.getByText('Card 2 of 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Again' }))

    expect(screen.getByText('1 of 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('1 of 2')).toBeNull()
  })
})
