import { expect, it } from 'vitest'
import { heroLines, moveWords, weekNumber } from './weekWords'

it('says how the week went', () => {
  expect(heroLines(4, 2)).toEqual(['Four finished,', 'two slipped.'])
  expect(heroLines(4, 0)).toEqual(['Four finished,', 'nothing slipped.'])
  expect(heroLines(0, 1)).toEqual(['Nothing finished,', 'one slipped.'])
  expect(heroLines(23, 21)).toEqual(['23 finished,', '21 slipped.'])
})

it('names the button after how many it moves', () => {
  expect([1, 2, 5].map(moveWords)).toEqual(['Move it to today', 'Move both to today', 'Move all 5 to today'])
})

it('counts the weeks of the semester from its first Monday', () => {
  const semester = { startDate: '2026-01-20', endDate: '2026-06-03' } // a Tuesday and a Wednesday
  expect(weekNumber('2026-01-19', semester)).toBe('week 1 of 20')
  expect(weekNumber('2026-03-02', semester)).toBe('week 7 of 20')
  expect(weekNumber('2026-01-12', semester)).toBeNull()
  expect(weekNumber('2026-06-08', semester)).toBeNull()
  expect(weekNumber('2026-03-02', { startDate: null, endDate: null })).toBeNull()
})
