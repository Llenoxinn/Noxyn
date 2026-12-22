import { describe, expect, it } from 'vitest'
import { MARKS, runs } from './marks'

describe('runs', () => {
  it('merges each row of filled pixels into one run per stretch', () => {
    expect(runs(['##.#', '....', '####'])).toEqual([
      { x: 0, y: 0, w: 2 },
      { x: 3, y: 0, w: 1 },
      { x: 0, y: 2, w: 4 },
    ])
  })

  it('draws every pixel of every mark exactly once', () => {
    for (const rows of Object.values(MARKS)) {
      const filled = rows.join('').split('').filter((c) => c === '#').length
      expect(runs(rows).reduce((n, r) => n + r.w, 0)).toBe(filled)
    }
  })
})
