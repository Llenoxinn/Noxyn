import { describe, expect, it } from 'vitest'
import type { TaskItem } from '../../api/types'
import { doneToday, groupOpen, kindOf, laterDue } from './groups'

// Mon 8 Mar 2027, 13:10 Manila.
const NOW = new Date('2027-03-08T05:10:00Z')
const task = (id: number, dueAt: string | null, extra: Partial<TaskItem> = {}): TaskItem => ({
  id, title: `t${id}`, details: null, courseCode: 'CMSC 141', type: 'assignment', priority: 'normal', dueAt, completedAt: null, createdAt: '', updatedAt: '', ...extra,
})

describe('groupOpen', () => {
  it('splits on Manila days: 23:59 today stays today, 00:00 in seven days is next', () => {
    const groups = groupOpen(
      [
        task(1, '2027-03-07T15:59:00Z'), // yesterday 23:59
        task(2, '2027-03-07T16:00:00Z'), // today 00:00
        task(3, '2027-03-08T15:59:00Z'), // today 23:59
        task(4, '2027-03-08T16:00:00Z'), // tomorrow
        task(5, '2027-03-14T15:59:00Z'), // in 6 days
        task(6, '2027-03-14T16:00:00Z'), // in 7 days
        task(7, null),
        task(8, '2027-03-08T01:00:00Z', { completedAt: '2027-03-08T02:00:00Z' }),
      ],
      NOW,
    )
    expect(groups.map((g) => [g.name, g.tasks.map((t) => t.id)])).toEqual([
      ['overdue/', [1]],
      ['today/', [2, 3]],
      ['this-week/', [4, 5]],
      ['next/', [6]],
      ['no-date/', [7]],
    ])
  })

  it('leaves out empty groups and sorts by due time', () => {
    const groups = groupOpen([task(2, '2027-03-08T09:00:00Z'), task(1, '2027-03-08T07:00:00Z')], NOW)
    expect(groups.map((g) => [g.name, g.tasks.map((t) => t.id)])).toEqual([['today/', [1, 2]]])
  })
})

it('doneToday keeps only what was finished on this Manila day, oldest first', () => {
  const done = doneToday(
    [
      task(1, null, { completedAt: '2027-03-08T04:58:00Z' }),
      task(2, null, { completedAt: '2027-03-07T15:59:00Z' }), // yesterday in Manila
      task(3, null, { completedAt: '2027-03-07T16:00:00Z' }),
      task(4, null),
    ],
    NOW,
  )
  expect(done.map((t) => t.id)).toEqual([3, 1])
})

describe('laterDue', () => {
  it('counts from today for a late task and keeps the time', () => {
    expect(laterDue('2027-03-06T15:00:00Z', 1, NOW)).toBe('2027-03-09T15:00:00.000Z')
  })
  it('counts from the due day for a task still ahead', () => {
    expect(laterDue('2027-03-11T02:00:00Z', 7, NOW)).toBe('2027-03-18T02:00:00.000Z')
  })
  it('gives a task without a date 23:59', () => {
    expect(laterDue(null, 1, NOW)).toBe('2027-03-09T15:59:00.000Z')
  })
})

it('kindOf writes the word after the course', () => {
  expect(kindOf(task(1, null, { type: 'project' }))).toBe('project')
  expect(kindOf(task(1, null, { type: 'other' }))).toBe('task')
  expect(kindOf(task(1, null, { seriesId: 'a', type: 'reading' }))).toBe('reading, weekly')
  expect(kindOf(task(1, null, { priority: 'high' }))).toBe('assignment, high priority')
})
