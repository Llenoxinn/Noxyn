import { describe, expect, it } from 'vitest'
import { depText, setText } from './normalization'

describe('normalization text', () => {
  it('writes a set in braces', () => {
    expect(setText(['Street', 'City'])).toBe('{Street, City}')
    expect(setText([])).toBe('{}')
  })

  it('writes a dependency with an arrow', () => {
    expect(depText({ left: ['Street', 'City'], right: ['Zip'] })).toBe('Street, City → Zip')
  })
})
