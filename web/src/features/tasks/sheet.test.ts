import { describe, expect, it } from 'vitest'
import { dayWord, mentionedCourse, repeatDates, repeatMonths, weekFrom } from './sheet'

const NOW = new Date('2027-03-08T05:10:00Z') // Mon 8 Mar 2027

it('weekFrom gives the seven Manila days from today', () => {
  const week = weekFrom(new Date('2027-03-07T16:30:00Z'))
  expect(week.map((d) => `${d.name} ${d.num}`)).toEqual(['Mon 8', 'Tue 9', 'Wed 10', 'Thu 11', 'Fri 12', 'Sat 13', 'Sun 14'])
  expect(week[0].key).toBe('2027-03-08')
})

it('dayWord says today, late days, the weekday, and the month past this week', () => {
  expect(dayWord('2027-03-08', NOW)).toBe('today')
  expect(dayWord('2027-03-07', NOW)).toBe('yesterday')
  expect(dayWord('2027-03-05', NOW)).toBe('3 days late')
  expect(dayWord('2027-03-09', NOW)).toBe('Tue 9')
  expect(dayWord('2027-03-23', NOW)).toBe('Tue 23 Mar')
})

describe('repeating dates', () => {
  // Monday is 0, as the prototype's repeat row is drawn.
  const dates = repeatDates('2027-03-09', [1, 3], '2027-06-01')

  it('takes every chosen weekday from the start day to the end day', () => {
    expect(dates).toHaveLength(25)
    expect(dates.slice(0, 3)).toEqual(['2027-03-09', '2027-03-11', '2027-03-16'])
    expect(dates.at(-1)).toBe('2027-06-01')
  })

  it('lays them out a row per weekday and a column per month, wide enough for the fullest one', () => {
    const grid = repeatMonths(dates, [3, 1])
    expect(grid.months.map((m) => m.name)).toEqual(['Mar', 'Apr', 'May', 'Jun'])
    expect(grid.months.map((m) => m.weight)).toEqual([4, 5, 4, 1])
    expect(grid.rows.map((r) => r.day)).toEqual([1, 3])
    expect(grid.rows[0].cells[3]).toEqual(['2027-06-01'])
    expect(grid.rows[1].cells[3]).toEqual([])
  })
})

it('mentionedCourse finds a code only as whole words', () => {
  const codes = ['PE 2', 'CMSC 141', 'MATH 10']
  expect(mentionedCourse('Type 2 quiz', codes)).toBeUndefined()
  expect(mentionedCourse('PE 20 laps', codes)).toBeUndefined()
  expect(mentionedCourse('Math 100 reading', codes)).toBeUndefined()
  expect(mentionedCourse('pe 2 fitness log', codes)).toBe('PE 2')
  expect(mentionedCourse('Review cmsc141 notes', codes)).toBe('CMSC 141')
  expect(mentionedCourse('Quiz (MATH 10).', codes)).toBe('MATH 10')
})
