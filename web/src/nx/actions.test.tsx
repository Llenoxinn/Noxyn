import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FoldButton } from './FoldButton'
import { FuseButton } from './FuseButton'
import { DoneRow, TaskRow } from './TaskRow'
import type { RowTask } from './TaskRow'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

describe('FuseButton', () => {
  const setup = () => {
    const p = { onDo: vi.fn(), onUndo: vi.fn(), onEnd: vi.fn() }
    const view = render(
      <FuseButton done="Done" className="btn sec" {...p}>
        Mark it done
      </FuseButton>,
    )
    return { ...p, ...view, button: screen.getByRole('button') }
  }

  it('arms, and a second press takes it back', async () => {
    const { button, onDo, onUndo, onEnd } = setup()
    fireEvent.click(button)
    expect(onDo).toHaveBeenCalled()
    expect(button).toHaveClass('armed')
    expect(button.querySelector('.fuse u')).not.toBeNull()
    expect(button).toHaveTextContent('DoneUndo')
    fireEvent.click(button)
    expect(onUndo).toHaveBeenCalled()
    expect(button).not.toHaveClass('armed')
    expect(button.querySelector('.fuse')).toBeNull()
    expect(button).toHaveTextContent('Mark it done')
    await pass(6000)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('ends when the 5 s fuse has burned out', async () => {
    const { button, onEnd } = setup()
    fireEvent.click(button)
    await pass(4900)
    expect(onEnd).not.toHaveBeenCalled()
    await pass(200)
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(button).not.toHaveClass('armed')
    expect(button).toHaveTextContent('Mark it done')
  })

  it('still finishes if it leaves the page while burning', () => {
    const { button, onEnd, unmount } = setup()
    fireEvent.click(button)
    unmount()
    expect(onEnd).toHaveBeenCalledTimes(1)
  })
})

describe('FoldButton', () => {
  it('folds, lands as a tick, then offers itself again', async () => {
    const run = vi.fn()
    render(<FoldButton label="Save" run={run} />)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('btn', 'pri', 'fold')
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveClass('pending')
    await pass(500)
    expect(run).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    expect(button.querySelector('.plane.tickd')).not.toBeNull()
    await pass(1700)
    expect(button).toHaveTextContent('Save')
    expect(button).not.toHaveAttribute('aria-busy')
  })

  it('says so when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<FoldButton label="Save" run={() => Promise.reject(new Error('no'))} />)
    fireEvent.click(screen.getByRole('button'))
    await pass(500)
    expect(screen.getByRole('status')).toHaveTextContent("That didn't save. Try again")
    await pass(2600)
    expect(screen.getByRole('button')).toHaveTextContent('Save')
    vi.restoreAllMocks()
  })
})

const now = new Date('2027-03-08T13:10:00+08:00')
const task: RowTask = { id: 92, title: 'ER diagram for library schema', courseCode: 'CMSC 127', kind: 'project', dueAt: '2027-03-08T14:00:00+08:00', completedAt: null }
const callbacks = () => ({ onDone: vi.fn(), onFocus: vi.fn(), onLater: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() })

function Row({ t = task, p }: { t?: RowTask; p: ReturnType<typeof callbacks> }) {
  const [open, setOpen] = useState(false)
  return (
    <MemoryRouter>
      <ul className="tasks">
        <TaskRow task={t} now={now} open={open} onMore={setOpen} {...p} />
      </ul>
    </MemoryRouter>
  )
}

describe('TaskRow', () => {
  const box = () => screen.getByRole('button', { name: `Mark ${task.title} done` })
  const row = () => screen.getByRole('listitem')

  it('arms the row, and Undo restores it', async () => {
    const p = callbacks()
    render(<Row p={p} />)
    fireEvent.click(box())
    expect(row()).toHaveClass('task', 'isdone')
    expect(row().querySelector('.fuse')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }))
    expect(row()).not.toHaveClass('isdone')
    expect(row().querySelector('.fuse')).toBeNull()
    expect(document.activeElement).toBe(box())
    await pass(6000)
    expect(p.onDone).not.toHaveBeenCalled()
  })

  it('takes the tick back when the box is pressed again', async () => {
    const p = callbacks()
    render(<Row p={p} />)
    fireEvent.click(box())
    fireEvent.click(box())
    expect(row()).not.toHaveClass('isdone')
    await pass(6000)
    expect(p.onDone).not.toHaveBeenCalled()
  })

  it('finishes after the fuse', async () => {
    const p = callbacks()
    render(<Row p={p} />)
    fireEvent.click(box())
    await pass(5100)
    expect(p.onDone).toHaveBeenCalledTimes(1)
  })

  it('ignores the box while the row closes up after the fuse', async () => {
    const p = callbacks()
    render(<Row p={p} />)
    const close = { onfinish: null as null | (() => void), oncancel: null as null | (() => void) }
    Object.defineProperty(row(), 'animate', { value: () => close })
    fireEvent.click(box())
    await pass(5100)
    expect(p.onDone).not.toHaveBeenCalled()
    fireEvent.click(box())
    expect(row().querySelector('.fuse')).toBeNull()
    act(() => close.onfinish?.())
    expect(p.onDone).toHaveBeenCalledTimes(1)
  })

  it('opens its actions inside the row and reports them', () => {
    const p = callbacks()
    render(<Row p={p} />)
    const dots = screen.getByRole('button', { name: `More for ${task.title}` })
    fireEvent.click(dots)
    expect(row()).toHaveClass('open')
    expect(dots).toHaveAttribute('aria-expanded', 'true')
    for (const name of ['Focus on it', 'Tomorrow', 'Next week', 'Edit', 'Delete']) fireEvent.click(screen.getByRole('button', { name }))
    expect(p.onFocus).toHaveBeenCalled()
    expect(p.onLater.mock.calls).toEqual([[1], [7]])
    expect(p.onEdit).toHaveBeenCalled()
    expect(p.onDelete).toHaveBeenCalled()
    fireEvent.click(dots)
    expect(row()).not.toHaveClass('open')
  })

  it('offers "A day later" for a task that is already ahead', () => {
    render(<Row p={callbacks()} t={{ ...task, dueAt: '2027-03-10T14:00:00+08:00' }} />)
    expect(screen.getByRole('button', { name: 'A day later' })).toBeInTheDocument()
  })

  it('has a done form with an Undo', () => {
    const onUndo = vi.fn()
    render(
      <ul>
        <DoneRow task={{ ...task, completedAt: '2027-03-08T10:41:00+08:00' }} onUndo={onUndo} />
      </ul>,
    )
    expect(screen.getByRole('listitem')).toHaveClass('task', 'isdone', 'was')
    expect(screen.getByRole('listitem')).toHaveTextContent('CMSC 127, 10:41')
    fireEvent.click(screen.getByRole('button', { name: `Undo ${task.title}` }))
    expect(onUndo).toHaveBeenCalled()
  })
})
