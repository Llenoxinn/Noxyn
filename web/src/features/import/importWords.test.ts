import { expect, it } from 'vitest'
import { doing } from './importWords'

const items = [
  { externalId: 'a', status: 'new' as const },
  { externalId: 'b', status: 'new' as const },
  { externalId: 'c', status: 'updated' as const },
  { externalId: 'd', status: 'kept' as const },
]

it('says what the button is about to do with the ticked rows', () => {
  expect(doing(items, new Set(['a', 'b', 'c']))).toBe('Add 2, change 1')
  expect(doing(items, new Set(['a']))).toBe('Add 1')
  expect(doing(items, new Set(['c']))).toBe('Change 1')
  expect(doing(items, new Set())).toBe('Nothing ticked')
  expect(doing(items, new Set(['d']))).toBe('Nothing ticked') // your edit stays
})
