import { expect, it } from 'vitest'
import { chairs, leftWords } from './chairs'

const s = { limitHours: 9.6, usedHours: 3, remainingHours: 6.6, status: 'ok' as const }

it('draws a chair for each hour of the limit and empties the missed ones', () => {
  expect(chairs(9.6, 0)).toEqual({ total: 9, gone: 0 })
  expect(chairs(9.6, 3)).toEqual({ total: 9, gone: 3 })
  expect(chairs(9.6, 10.5)).toEqual({ total: 9, gone: 9 })
})

it('never looks empty while hours are left, nor full once one is missed', () => {
  expect(chairs(9.6, 9.5)).toEqual({ total: 9, gone: 8 })
  expect(chairs(9.6, 0.25)).toEqual({ total: 9, gone: 1 })
  expect(chairs(200, 100)).toEqual({ total: 40, gone: 20 }) // a typed limit cannot fill the page
  expect(chairs(0.5, 0)).toEqual({ total: 1, gone: 0 })
  expect(chairs(0, 0)).toEqual({ total: 0, gone: 0 })
})

it('says how many classes are left', () => {
  expect(leftWords(s, 1.5)).toEqual({ big: '6.6 h left', rest: 'Four more classes before the limit.' })
  expect(leftWords({ ...s, remainingHours: 1.5 }, 1.5).rest).toBe('One more class before the limit.')
  expect(leftWords(s, null).rest).toBe('')
  expect(leftWords({ ...s, remainingHours: 0.6, status: 'near' }, 1.5)).toEqual({ big: '0.6 h left', rest: 'Missing one more class passes the limit.' })
  expect(leftWords({ ...s, remainingHours: -0.9, status: 'over' }, 1.5)).toEqual({ big: '0.9 h over', rest: 'You are past the limit. Talk to your instructor.' })
})
