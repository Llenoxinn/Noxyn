import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 30000 })
import { ToastProvider } from '../../../components/ui'
import ApaTool from './ApaTool'

function setup() {
  const user = userEvent.setup({ delay: null })
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  render(
    <ToastProvider>
      <ApaTool />
    </ToastProvider>,
  )
  return { user, writeText }
}

describe('ApaTool', () => {
  it('builds a reference with italic journal and copies it with a toast', async () => {
    const { user, writeText } = setup()
    await user.type(screen.getByLabelText('Author 1 last name'), 'Smith')
    await user.type(screen.getByLabelText('Author 1 given names'), 'John')
    await user.type(screen.getByLabelText('Year'), '2020')
    await user.type(screen.getByLabelText('Article title'), 'Learning automata')
    await user.type(screen.getByLabelText('Journal name'), 'Journal of Computing')
    await user.type(screen.getByLabelText('DOI'), '10.1000/xyz')

    const preview = screen.getByLabelText('Formatted reference')
    expect(preview).toHaveTextContent('Smith, J. (2020). Learning automata. Journal of Computing. https://doi.org/10.1000/xyz')
    expect(preview.querySelector('em')).toHaveTextContent('Journal of Computing')

    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Smith, J. (2020).'))
    expect(await screen.findByText('Reference copied')).toBeInTheDocument()
  })

  it('caps authors at 20', async () => {
    const { user } = setup()
    for (let i = 0; i < 25; i++) {
      const add = screen.getByRole('button', { name: 'Add author' })
      if ((add as HTMLButtonElement).disabled) break
      await user.click(add)
    }
    expect(screen.getByLabelText('Author 20 last name')).toBeInTheDocument()
    expect(screen.queryByLabelText('Author 21 last name')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add author' })).toBeDisabled()
  }, 30000)
})
