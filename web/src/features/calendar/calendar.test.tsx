import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { tasksByDay } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { DayPanel } from './DayPanel'
import { MonthGrid } from './MonthGrid'

const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 'Task', details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal',
  dueAt: null, completedAt: null, createdAt: '', updatedAt: '', ...over,
})
const slots: ScheduleSlot[] = [
  { id: 1, courseCode: 'CMSC 127', dayOfWeek: 2, startTime: '10:00', endTime: '11:30', room: 'Rm 204', kind: 'lecture' },
]
const tasks = [
  task({ id: 1, title: 'Late night DFA', dueAt: '2026-12-08T15:59:00Z' }), // 23:59 Manila, Dec 8
  task({ id: 2, title: 'Midnight quiz', dueAt: '2026-12-08T16:00:00Z' }), // 00:00 Manila, Dec 9
]
const map = tasksByDay(tasks)

function Harness({ onOpen = () => {} }: { onOpen?: (k: DayKey) => void }) {
  const [key, setKey] = useState<DayKey>('2026-12-08')
  return <MonthGrid focusKey={key} today="2026-12-08" tasksMap={map} slots={slots} onFocusKey={setKey} onOpen={onOpen} />
}

describe('MonthGrid keyboard', () => {
  it('arrow keys move focus by day and week, Enter opens', async () => {
    const onOpen = vi.fn()
    const user = userEvent.setup()
    render(<Harness onOpen={onOpen} />)
    const cell = (key: string) => document.querySelector<HTMLElement>(`[data-day="${key}"]`)!

    cell('2026-12-08').focus()
    await user.keyboard('{ArrowRight}')
    expect(cell('2026-12-09')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(cell('2026-12-16')).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowUp}')
    expect(cell('2026-12-08')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledWith('2026-12-08')
  })

  it('uses a roving tabindex and marks today', () => {
    render(<Harness />)
    expect(document.querySelectorAll('[data-day][tabindex="0"]')).toHaveLength(1)
    expect(document.querySelector('[aria-current="date"]')).toHaveAttribute('data-day', '2026-12-08')
  })

  it('labels each day with counts and workload in words', () => {
    render(<Harness />)
    expect(screen.getByRole('button', { name: /Tuesday 8 December, today, 1 task due, 1 class, Light workload/ })).toBeInTheDocument()
  })

  it('shows at most 3 chips and +N', () => {
    const many = tasksByDay([1, 2, 3, 4, 5].map((i) => task({ id: i, title: `T${i}`, dueAt: '2026-12-10T02:00:00Z' })))
    render(<MonthGrid focusKey="2026-12-10" today="2026-12-08" tasksMap={many} slots={[]} onFocusKey={() => {}} onOpen={() => {}} />)
    expect(screen.getByText('+2')).toBeInTheDocument()
  })
})

describe('DayPanel', () => {
  it('lists tasks by Manila date: 23:59 on the 8th, not the 9th', () => {
    render(
      <MemoryRouter>
        <DayPanel dayKey="2026-12-08" onClose={() => {}} tasksMap={map} slots={slots} />
      </MemoryRouter>,
    )
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Late night DFA')).toBeInTheDocument()
    expect(within(dialog).queryByText('Midnight quiz')).not.toBeInTheDocument()
    expect(within(dialog).getByText('11:59 PM · CMSC 141')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Late night DFA/ })).toHaveAttribute('href', '/tasks')
    // Tuesday class
    expect(within(dialog).getByText('CMSC 127')).toBeInTheDocument()
    expect(within(dialog).getByText(/Rm 204/)).toBeInTheDocument()
  })

  it('shows the next day task on the 9th', () => {
    render(
      <MemoryRouter>
        <DayPanel dayKey="2026-12-09" onClose={() => {}} tasksMap={map} slots={slots} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Midnight quiz')).toBeInTheDocument()
    expect(screen.getByText('No classes.')).toBeInTheDocument()
  })
})
