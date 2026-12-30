import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { classHoursOn, focusBlocks, heroOf, lateDue, movedDue, shortTitle, splitTasks, streakDays, weekOf } from './todayModel'

// Monday 8 March 2027, 13:10 in Manila.
const NOW = new Date('2027-03-08T13:10:00+08:00')
const at = (s: string) => new Date(`${s}:00+08:00`).toISOString()

let id = 0
const task = (title: string, due: string | null, over: Partial<TaskItem> = {}): TaskItem => ({
  id: ++id, title, details: null, courseCode: 'CMSC 127', type: 'project', priority: 'normal',
  dueAt: due && at(due), completedAt: null, createdAt: at('2027-03-01T08:00'), updatedAt: at('2027-03-01T08:00'), ...over,
})
const slot = (courseCode: string, dayOfWeek: number, startTime: string, endTime: string, room: string | null = null, kind: ScheduleSlot['kind'] = 'lecture'): ScheduleSlot =>
  ({ id: ++id, courseCode, dayOfWeek: dayOfWeek as ScheduleSlot['dayOfWeek'], startTime, endTime, room, kind })
const SLOTS = [slot('MATH 10', 1, '10:00', '11:00'), slot('CMSC 133', 1, '14:30', '17:30', 'ICS Lab 2', 'lab'), slot('ARTS 1', 2, '08:30', '10:00', 'AS 101')]

describe('splitTasks', () => {
  it('splits by the Manila day, and only today’s ticks are done today', () => {
    const list = [
      task('late', '2027-03-07T23:59'),
      task('midnight', '2027-03-08T00:00'),
      task('tonight', '2027-03-08T23:59'),
      task('tomorrow', '2027-03-09T00:00'),
      task('someday', null),
      task('done now', '2027-03-08T11:00', { completedAt: at('2027-03-08T12:58') }),
      task('done early', '2027-03-08T11:00', { completedAt: at('2027-03-08T10:41') }),
      task('done before', '2027-03-07T11:00', { completedAt: at('2027-03-07T23:00') }),
    ]
    const s = splitTasks(list, NOW)
    const names = (l: TaskItem[]) => l.map((t) => t.title)
    expect(names(s.late)).toEqual(['late'])
    expect(names(s.today)).toEqual(['midnight', 'tonight'])
    expect(names(s.later)).toEqual(['tomorrow'])
    expect(names(s.done)).toEqual(['done early', 'done now'])
  })
})

describe('shortTitle', () => {
  it('keeps the first two words, without the punctuation that joined them to the rest', () => {
    expect(shortTitle('ER diagram for library schema')).toBe('ER diagram')
    expect(shortTitle('Lab 5: assembly loops')).toBe('Lab 5')
    expect(shortTitle('Essay')).toBe('Essay')
  })
})

describe('heroOf', () => {
  const day = [task('a', '2027-03-08T14:00'), task('b', '2027-03-08T14:30'), task('c', '2027-03-08T19:00'), task('d', '2027-03-08T21:30')]

  it('counts what is due before the next class starts, and the minutes free', () => {
    expect(heroOf(day, SLOTS, NOW)).toEqual({ lines: ['Two things before', 'your CMSC 133 lab.'], sub: '1 h 20 m free. ICS Lab 2 at 14:30.' })
  })

  it('takes the next class, not a fixed hour, and names the course without a room', () => {
    expect(heroOf(day, [slot('MATH 10', 1, '20:00', '21:00')], NOW)).toEqual({ lines: ['Three things before', 'your MATH 10 class.'], sub: '6 h 50 m free. MATH 10 at 20:00.' })
  })

  it('counts free time from the end of the class that is running', () => {
    const slots = [slot('MATH 10', 1, '13:00', '14:00'), slot('CMSC 133', 1, '15:00', '16:00', 'ICS Lab 2', 'lab')]
    expect(heroOf([], slots, NOW).sub).toBe('1 h free. ICS Lab 2 at 15:00.')
  })

  it('says what is left tonight once the classes are over', () => {
    const later = new Date('2027-03-08T18:00:00+08:00')
    expect(heroOf(day, SLOTS, later)).toEqual({ lines: ['Four things left', 'tonight.'], sub: 'Next class: ARTS 1, Tue 08:30.' })
    expect(heroOf([day[0]], SLOTS, later).lines).toEqual(['One thing left', 'tonight.'])
  })

  it('says all done when nothing is left, and nothing before a class', () => {
    expect(heroOf([], SLOTS, new Date('2027-03-08T18:00:00+08:00')).lines).toEqual(['All done.', 'Go outside.'])
    expect(heroOf([], SLOTS, NOW).lines).toEqual(['Nothing before', 'your CMSC 133 lab.'])
    expect(heroOf([], [], NOW)).toEqual({ lines: ['All done.', 'Go outside.'], sub: null })
  })
})

describe('moving a task', () => {
  it('keeps the hour, counting from today for a late one', () => {
    expect(movedDue(at('2027-03-06T23:00'), 1, NOW)).toBe(at('2027-03-09T23:00'))
    expect(movedDue(at('2027-03-11T15:00'), 7, NOW)).toBe(at('2027-03-18T15:00'))
    expect(movedDue(null, 1, NOW)).toBe(at('2027-03-09T23:59'))
  })

  it('puts carried-over work at 21:00 tonight, or at midnight’s edge after that', () => {
    expect(lateDue(NOW)).toEqual({ dueAt: at('2027-03-08T21:00'), time: '21:00' })
    expect(lateDue(new Date('2027-03-08T21:30:00+08:00'))).toEqual({ dueAt: at('2027-03-08T23:59'), time: '23:59' })
  })
})

describe('weekOf', () => {
  it('takes this week’s classes, plans and deadlines, Monday first', () => {
    const slots = [...SLOTS, slot('PE 2', 0, '07:00', '09:00'), { ...slot('CMSC 141', 3, '15:00', '16:30'), endDate: '2027-03-01' }]
    const list = [
      task('planned', '2027-03-12T17:00', { plannedStartAt: at('2027-03-09T19:00'), estimateMinutes: 120 }),
      task('done', '2027-03-08T11:00', { completedAt: at('2027-03-08T10:00') }),
      task('next week', '2027-03-15T11:00'),
    ]
    const w = weekOf(slots, list, NOW)
    expect(w.classes).toEqual([
      { course: 'math10', day: 0, from: 10, to: 11 },
      { course: 'cmsc133', day: 0, from: 14.5, to: 17.5 },
      { course: 'arts1', day: 1, from: 8.5, to: 10 },
      { course: 'pe2', day: 6, from: 7, to: 9 },
    ])
    expect(w.plans).toEqual([{ day: 1, from: 19, to: 21 }])
    expect(w.due).toEqual([{ day: 4, at: 17 }, { day: 0, at: 11 }])
    expect(w.note).toBe('8 to 14 Mar')
    expect(w.label).toBe('The week of 8 March')
    expect(w.days[0]).toEqual({ name: 'Mon', date: 8, today: true })
    expect(weekOf([], [], new Date('2027-03-31T10:00:00+08:00')).note).toBe('29 Mar to 4 Apr')
  })
})

describe('practice numbers', () => {
  it('lays the streak out a day at a time, ending today or yesterday', () => {
    const heat = [{ date: '2027-03-05', count: 2 }, { date: '2027-03-06', count: 1 }, { date: '2027-03-07', count: 3 }]
    expect(streakDays(heat, 3, NOW)).toEqual([2, 1, 3])
    expect(streakDays([...heat, { date: '2027-03-08', count: 1 }], 4, NOW)).toEqual([2, 1, 3, 1])
    expect(streakDays(heat, 0, NOW)).toEqual([])
    expect(streakDays(heat, 45, NOW)).toHaveLength(30)
  })

  it('makes a building of each focus block, grouped by Manila day', () => {
    const session = (start: string, end: string, courseCode: string | null) => ({ courseCode, startedAt: at(start), endedAt: at(end) })
    expect(focusBlocks([session('2027-03-08T09:20', '2027-03-08T09:45', 'CMSC 133'), session('2027-03-02T23:00', '2027-03-02T23:50', null), session('2027-03-08T10:00', '2027-03-08T10:00', 'ARTS 1')], NOW)).toEqual([
      { course: null, minutes: 50, day: 'Tue' },
      { course: 'cmsc133', minutes: 25, day: 'today' },
    ])
  })

  it('adds up the class hours of a Manila date', () => {
    expect(classHoursOn(SLOTS, '2027-03-08')).toBe(4) // Monday: 1 h and 3 h
    expect(classHoursOn([slot('PE 2', 2, '08:00', '09:20')], '2027-03-09')).toBe(1.33)
    expect(classHoursOn([{ ...slot('PE 2', 2, '08:00', '09:20'), endDate: '2027-03-08' }], '2027-03-09')).toBe(0)
    expect(classHoursOn(SLOTS, '2027-03-14')).toBe(0)
  })
})
