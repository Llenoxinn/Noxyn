import { describe, expect, it } from 'vitest'
import { addEpsilon, ruleLines, treeText } from './grammarLab'

describe('ruleLines', () => {
  it('groups alternatives by left side, in first-seen order, with ε for empty', () => {
    expect(ruleLines([
      { left: 'S0', right: ['S'] },
      { left: 'S', right: ['a', 'S', 'b'] },
      { left: 'S0', right: [] },
      { left: 'S', right: ['<a>', 'B'] },
    ])).toEqual(['S0 → S | ε', 'S → a S b | <a> B'])
  })
})

describe('addEpsilon', () => {
  it('adds ε as a new alternative of the last rule', () => {
    expect(addEpsilon('S -> a')).toBe('S -> a | ε')
    expect(addEpsilon('S -> aSb\nA -> b\n')).toBe('S -> aSb\nA -> b | ε\n')
  })

  it('starts a rule for empty text', () => {
    expect(addEpsilon('')).toBe('S -> ε')
    expect(addEpsilon('\n')).toBe('S -> ε\n')
  })

  it('fills an empty alternative', () => {
    expect(addEpsilon('S -> a |')).toBe('S -> a | ε')
    expect(addEpsilon('S ->')).toBe('S -> ε')
  })
})

describe('treeText', () => {
  it('writes a tree in bracket form', () => {
    expect(treeText({ symbol: 'S', children: [{ symbol: 'A', children: [{ symbol: 'a', children: [] }] }, { symbol: 'b', children: [] }] }))
      .toBe('[S [A a] b]')
  })
})
