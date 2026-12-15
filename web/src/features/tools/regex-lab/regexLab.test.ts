import { describe, expect, it } from 'vitest'
import { dfaEdges, groups, nfaEdges, setOf, toMermaid } from './regexLab'

describe('toMermaid', () => {
  it('marks the start, accepting and dead states', () => {
    const text = toMermaid('M', 3, (i) => i === 1, (i) => i === 2, [{ from: 0, to: 1, label: 'a' }])
    expect(text).toContain('flowchart LR')
    expect(text).toContain('start(( )) --> s0')
    expect(text).toContain('s0(("M0"))')
    expect(text).toContain('s1((("M1")))')
    expect(text).toContain('s0 -->|"a"| s1')
    expect(text).toContain('class s2 dead')
  })

  it('escapes symbols that would break the diagram syntax', () => {
    const text = toMermaid('M', 1, () => false, () => false, [{ from: 0, to: 0, label: '"' }, { from: 0, to: 0, label: '<' }])
    expect(text).toContain('|"#34;"|')
    expect(text).toContain('|"#60;"|')
  })
})

describe('edges', () => {
  it('merges DFA symbols that share a target', () => {
    const states = [{ members: [0], accepting: true, dead: false, next: [0, 0] }]
    expect(dfaEdges(['0', '1'], states)).toEqual([{ from: 0, to: 0, label: '0, 1' }])
  })

  it('labels NFA edges without a symbol with ε', () => {
    expect(nfaEdges({ start: 0, accept: 1, edges: [{ from: 0, symbol: null, to: 1 }] })).toEqual([{ from: 0, to: 1, label: 'ε' }])
  })
})

it('writes sets of states, with ∅ for none', () => {
  expect(setOf('q', [2, 0])).toBe('{q0, q2}')
  expect(setOf('q', [])).toBe('∅')
})

it('turns group numbers into sets', () => {
  expect(groups([0, 1, 0])).toBe('{D0, D2} {D1}')
})
