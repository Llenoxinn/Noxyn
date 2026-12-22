import { describe, expect, it } from 'vitest'
import { dayLabel, tagOf } from './tags'

// Mon 8 Mar 2027, 13:10 in Manila: the prototype's clock.
const now = new Date('2027-03-08T13:10:00+08:00')
const due = (dueAt: string | null, completedAt: string | null = null) => tagOf({ dueAt, completedAt }, now)

describe('tagOf', () => {
  it('says done, whatever the date', () => {
    expect(due('2027-03-01T10:00:00+08:00', '2027-03-08T10:41:00+08:00')).toEqual({ kind: 'done', text: 'done' })
  })

  it('flags only a day that has passed', () => {
    expect(due('2027-03-06T23:00:00+08:00')).toEqual({ kind: 'late', text: '2 days late' })
    expect(due('2027-03-07T23:59:00+08:00')).toEqual({ kind: 'late', text: 'yesterday' })
  })

  it('shows the hourglass today when under two hours are left, or the hour has gone', () => {
    expect(due('2027-03-08T14:00:00+08:00')).toEqual({ kind: 'soon', text: '14:00' })
    expect(due('2027-03-08T09:00:00+08:00')).toEqual({ kind: 'soon', text: '09:00' })
    expect(due('2027-03-08T15:10:00+08:00')).toEqual({ kind: 'time', text: '15:10' })
  })

  it('names the day for later dates, on the Manila side of midnight (P6)', () => {
    expect(due('2027-03-09T10:00:00+08:00')).toEqual({ kind: 'time', text: 'Tue 9, 10:00' })
    // 23:59 in Manila is still Monday; one minute later is Tuesday.
    expect(due('2027-03-08T15:59:00Z')).toEqual({ kind: 'time', text: '23:59' })
    expect(due('2027-03-08T16:00:00Z')).toEqual({ kind: 'time', text: 'Tue 9, 00:00' })
  })

  it('has nothing to say without a date', () => {
    expect(due(null)).toBeNull()
  })
})

describe('dayLabel', () => {
  it('is the prototype wording', () => {
    expect([0, -1, -3].map((n) => dayLabel(n, now))).toEqual(['today', 'yesterday', '3 days late'])
    expect(dayLabel(1, now)).toBe('Tue 9')
  })
})
