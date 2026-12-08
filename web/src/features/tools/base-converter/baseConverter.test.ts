import { describe, expect, it } from 'vitest'
import { allBases, fromTwosComplement, parseInBase, rangeFor, signExtend, twosComplement, wrap } from './baseConverter'

describe('parseInBase', () => {
  it('parses each base', () => {
    expect(parseInBase('1010', 2)).toBe(10n)
    expect(parseInBase('17', 8)).toBe(15n)
    expect(parseInBase('255', 10)).toBe(255n)
    expect(parseInBase('ff', 16)).toBe(255n)
    expect(parseInBase('-FF', 16)).toBe(-255n)
  })
  it('rejects invalid digits and empty input', () => {
    expect(parseInBase('12', 2)).toBeNull()
    expect(parseInBase('9', 8)).toBeNull()
    expect(parseInBase('g', 16)).toBeNull()
    expect(parseInBase('', 10)).toBeNull()
    expect(parseInBase('-', 10)).toBeNull()
  })
})

describe('allBases', () => {
  it('shows every base', () => {
    expect(allBases(255n)).toEqual({ 2: '11111111', 8: '377', 10: '255', 16: 'FF' })
    expect(allBases(-5n)[2]).toBe('-101')
  })
})

describe('twosComplement', () => {
  it('encodes -5 in 8 bits as 11111011', () => {
    const t = twosComplement(-5n, 8)
    expect(t.ok).toBe(true)
    expect(t.binary).toBe('11111011')
    expect(t.hex).toBe('FB')
    expect(t.steps).toHaveLength(3)
  })
  it('encodes positives with zero padding', () => {
    expect(twosComplement(5n, 8).binary).toBe('00000101')
    expect(twosComplement(5n, 16).binary).toBe('0000000000000101')
  })
  it('handles range edges at each width', () => {
    expect(rangeFor(8)).toEqual({ min: -128n, max: 127n })
    expect(twosComplement(-128n, 8).binary).toBe('10000000')
    expect(twosComplement(127n, 8).binary).toBe('01111111')
    expect(twosComplement(-32768n, 16).hex).toBe('8000')
    expect(twosComplement(-1n, 32).hex).toBe('FFFFFFFF')
    expect(rangeFor(32).max).toBe(2147483647n)
  })
  it('reports overflow and the wrapped value', () => {
    const t = twosComplement(128n, 8)
    expect(t.ok).toBe(false)
    expect(t.wrapped).toBe(-128n)
    expect(t.error).toMatch(/range -128 to 127/)
    expect(twosComplement(-129n, 8).wrapped).toBe(127n)
  })
})

describe('wrap, fromTwosComplement, signExtend', () => {
  it('wraps', () => {
    expect(wrap(256n, 8)).toBe(0n)
    expect(wrap(200n, 8)).toBe(-56n)
  })
  it('decodes patterns', () => {
    expect(fromTwosComplement('11111011')).toBe(-5n)
    expect(fromTwosComplement('01111111')).toBe(127n)
  })
  it('sign-extends negatives with ones and positives with zeros, keeping the value', () => {
    expect(signExtend('11111011', 16)).toBe('1111111111111011')
    expect(signExtend('00000101', 16)).toBe('0000000000000101')
    expect(fromTwosComplement(signExtend('11111011', 32))).toBe(-5n)
  })
})
