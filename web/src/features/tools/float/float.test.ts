import { describe, expect, it } from 'vitest'
import { formula } from './float'
import type { FloatResult } from '../theory/theoryApi'

const base: FloatResult = {
  format: 'single', hex: 'C0C80000', sign: 1, exponentBits: '10000001', fractionBits: '10010000000000000000000',
  exponent: 129, bias: 127, unbiased: 2, kind: 'normal', exact: '-6.25',
}

describe('formula', () => {
  it('writes a normal number with its hidden 1 and trims trailing zeros', () => {
    expect(formula(base)).toBe('(−1)^1 × 1.1001₂ × 2^(129 − 127) = −1.1001₂ × 2^2')
  })

  it('writes a subnormal with a leading 0', () => {
    expect(formula({ ...base, sign: 0, kind: 'subnormal', exponent: 0, unbiased: -126, fractionBits: '00000000000000000000001' }))
      .toBe('(−1)^0 × 0.00000000000000000000001₂ × 2^(1 − 127) = 0.00000000000000000000001₂ × 2^-126')
  })

  it('explains the special values', () => {
    expect(formula({ ...base, kind: 'zero' })).toBe('Exponent and fraction are all zeros: zero, with its sign.')
    expect(formula({ ...base, kind: 'infinity' })).toBe('Exponent all ones, fraction zero: infinity.')
    expect(formula({ ...base, kind: 'nan' })).toBe('Exponent all ones, fraction not zero: not a number.')
  })
})
