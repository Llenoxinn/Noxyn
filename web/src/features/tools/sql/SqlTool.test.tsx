import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SqlTool from './SqlTool'
import type { SqlDatabase } from './sql'

vi.setConfig({ testTimeout: 30000 })

const opened: SqlDatabase[] = []
vi.mock('./sqlEngine', () => ({
  openSampleDatabase: vi.fn(async () => {
    const db: SqlDatabase = {
      exec: vi.fn((sql: string) => {
        if (/bad/i.test(sql)) throw new Error('near "bad": syntax error')
        return [{ columns: ['n'], values: [[1], [2]] }]
      }),
      getRowsModified: () => 0,
      close: vi.fn(),
    }
    opened.push(db)
    return db
  }),
}))

describe('SqlTool', () => {
  it('runs with the button and Ctrl+Enter, shows a table, and shows errors inline', async () => {
    const user = userEvent.setup({ delay: null })
    render(<SqlTool />)
    const run = screen.getByRole('button', { name: 'Run' })
    await vi.waitFor(() => expect(run).toBeEnabled())
    await user.click(run)
    expect(screen.getByRole('columnheader', { name: 'n' })).toBeInTheDocument()
    expect(screen.getByText('2 rows')).toBeInTheDocument()

    const editor = screen.getByLabelText('SQL')
    await user.clear(editor)
    await user.type(editor, 'bad')
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(screen.getByRole('alert')).toHaveTextContent('syntax error')
  })

  it('reset reopens a fresh database and closes the old one', async () => {
    const user = userEvent.setup({ delay: null })
    render(<SqlTool />)
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled())
    const first = opened[opened.length - 1]
    await user.click(screen.getByRole('button', { name: 'Reset database' }))
    await vi.waitFor(() => expect(first.close).toHaveBeenCalled())
  })
})
