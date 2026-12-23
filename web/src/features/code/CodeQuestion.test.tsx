import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { SAMPLES } from '../../dev/codeSample'
import { CodeQuestion } from './CodeQuestion'

const sample = (kind: string, lang: string) => SAMPLES.find((q) => q.kind === kind && q.lang === lang)!

function show(kind: string, lang: string) {
  const onGrade = vi.fn()
  const view = render(
    <MemoryRouter>
      <CodeQuestion question={sample(kind, lang)} onGrade={onGrade} />
    </MemoryRouter>,
  )
  return { onGrade, view, user: userEvent.setup() }
}

describe('trace question', () => {
  it('corrects a wrong x86 answer, then steps through the program', async () => {
    const { user, onGrade } = show('trace', 'asm')
    const field = screen.getByRole('textbox', { name: 'Your answer' })
    expect(field).toHaveFocus()
    await user.keyboard('2')
    expect(onGrade).not.toHaveBeenCalled()
    await user.clear(field)
    await user.type(field, '9{Enter}')
    expect(screen.getByText('It is 10, not 9.')).toBeInTheDocument()
    expect(screen.getByText(/^step 1 of 19$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Step forward' }))
    expect(screen.getByText(/^step 2 of 19$/)).toBeInTheDocument()
    expect(screen.getByText('ECX').parentElement).toHaveClass('ch')
    expect(screen.getByRole('button', { name: 'Step forward' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /Again/ }))
    expect(onGrade).toHaveBeenCalledWith(false)
  })

  it('accepts the right SQL row count and grades from the keyboard', async () => {
    const { user, onGrade, view } = show('trace', 'sql')
    expect(screen.getByRole('table', { name: 'loans' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Check' }))
    expect(view.container.querySelector('#ans')).not.toHaveClass('right')
    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), '2{Enter}')
    expect(view.container.querySelector('#ans')).toHaveClass('right')
    expect(screen.getByText('Exactly.')).toBeInTheDocument()
    await user.click(document.body)
    await user.keyboard('2')
    expect(onGrade).toHaveBeenCalledWith(true)
  })
})

describe('code question', () => {
  it('runs the x86 starter, shows one way to do it, and only then offers a grade', async () => {
    const { user, onGrade } = show('code', 'asm')
    expect(screen.getByText('3 tests, nothing run yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Run/ }))
    expect(await screen.findByText('1 of 3 pass')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Got it/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show one way to do it' }))
    const editor = screen.getByRole('textbox', { name: 'Your x86 code. Press Escape, then Tab, to leave.' })
    expect(editor).toHaveValue((sample('code', 'asm') as { fix: string }).fix)
    await user.type(editor, '{Control>}{Enter}{/Control}')
    expect(await screen.findByText('All 3 pass')).toBeInTheDocument()
    // Typing 2 in the editor is not a grade.
    await user.type(editor, '2')
    expect(onGrade).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Got it/ }))
    expect(onGrade).toHaveBeenCalledWith(true)
  })

  it('marks the line that is wrong, and clears the mark on typing', async () => {
    const { user, view } = show('code', 'asm')
    const editor = screen.getByRole('textbox', { name: /x86 code/ })
    await user.clear(editor)
    await user.type(editor, 'frob eax')
    await user.click(screen.getByRole('button', { name: /Run/ }))
    expect(await screen.findByText('Stopped at line 1')).toBeInTheDocument()
    expect(view.container.querySelector('.ed-paint .bad em')).toHaveTextContent('“frob” is not an instruction Noxyn knows')
    await user.type(editor, ' ')
    expect(view.container.querySelector('.ed-paint em')).toBeNull()
  })
})
