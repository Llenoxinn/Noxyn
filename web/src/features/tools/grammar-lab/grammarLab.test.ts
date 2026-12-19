import { describe, expect, it } from 'vitest'
import { ruleLines, treeText } from './grammarLab'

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

describe('treeText', () => {
  it('writes a tree in bracket form', () => {
    expect(treeText({ symbol: 'S', children: [{ symbol: 'A', children: [{ symbol: 'a', children: [] }] }, { symbol: 'b', children: [] }] }))
      .toBe('[S [A a] b]')
  })
})
