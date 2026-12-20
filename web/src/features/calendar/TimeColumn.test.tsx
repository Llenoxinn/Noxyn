import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { TimeColumn } from './TimeColumn'

const slot = (over: Partial<ScheduleSlot>): ScheduleSlot => ({
  id: 1, courseCode: 'CMSC 127', dayOfWeek: 4, startTime: '10:00', endTime: '11:30', room: null, kind: 'lecture', ...over,
})
const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 'Quiz', details: null, courseCode: null, type: 'quiz', priority: 'normal',
  dueAt: '2026-12-10T02:00:00Z', completedAt: null, createdAt: '', updatedAt: '', ...over, // 10:00 Manila
})

function renderColumn(slots: ScheduleSlot[], tasks: TaskItem[]) {
  return render(
    <MemoryRouter>
      <TimeColumn dayKey="2026-12-10" today="2026-12-09" slots={slots} tasks={tasks} />
    </MemoryRouter>,
  )
}

describe('TimeColumn overlap', () => {
  it('lays out concurrent classes side by side', () => {
    const { container } = renderColumn(
      [slot({ id: 1, courseCode: 'CMSC 127' }), slot({ id: 2, courseCode: 'CMSC 141', startTime: '10:30', endTime: '12:00' })],
      [],
    )
    const blocks = [...container.querySelectorAll<HTMLElement>('.cal-block')]
    expect(blocks.map((b) => [b.style.left, b.style.width])).toEqual([
      ['0%', '50%'],
      ['50%', '50%'],
    ])
  })

  it('keeps task markers in their own lane, apart from the class blocks, and stacks same-time markers', () => {
    const { container } = renderColumn([slot({})], [task({ id: 1, title: 'Quiz' }), task({ id: 2, title: 'Lab report' })])
    const lane = container.querySelector('.cal-col__lane')!
    const classes = container.querySelector('.cal-col__classes')!
    expect(lane.contains(screen.getByRole('link', { name: 'Quiz, due 10:00' }))).toBe(true)
    expect(lane.querySelector('.cal-block')).toBeNull()
    expect(classes.querySelector('.cal-marker')).toBeNull()
    const [a, b] = [...container.querySelectorAll<HTMLElement>('.cal-marker')]
    expect(a.style.top).not.toBe(b.style.top)
  })
})
