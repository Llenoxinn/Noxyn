import { describe, expect, it } from 'vitest'
import { accepts, endsIn01, initialRun, step, toMermaid, validateDfa } from './dfa'

describe('endsIn01 sample machine', () => {
  it('is valid', () => expect(validateDfa(endsIn01)).toEqual([]))
  it('accepts 0101', () => expect(accepts(endsIn01, '0101')).toBe(true))
  it('rejects 011', () => expect(accepts(endsIn01, '011')).toBe(false))
  it('accepts 01 and rejects the empty string', () => {
    expect(accepts(endsIn01, '01')).toBe(true)
    expect(accepts(endsIn01, '')).toBe(false)
  })
})

describe('validateDfa', () => {
  it('reports missing transitions', () => {
    const d = { ...endsIn01, transitions: { ...endsIn01.transitions, q1: { '0': 'q1' } } }
    expect(validateDfa(d).join(' ')).toMatch(/q1.*1/)
  })
  it('reports a start state that is not a state', () => {
    expect(validateDfa({ ...endsIn01, start: 'zz' }).join(' ')).toMatch(/start/i)
  })
  it('reports accept states that are not states', () => {
    expect(validateDfa({ ...endsIn01, accept: ['nope'] }).join(' ')).toMatch(/accept/i)
  })
  it('reports duplicate or multi-character symbols and empty sets', () => {
    expect(validateDfa({ ...endsIn01, alphabet: ['0', '0'] }).join(' ')).toMatch(/duplicate/i)
    expect(validateDfa({ ...endsIn01, alphabet: ['ab'] }).join(' ')).toMatch(/single/i)
    expect(validateDfa({ ...endsIn01, states: [] }).length).toBeGreaterThan(0)
    expect(validateDfa({ ...endsIn01, alphabet: [] }).length).toBeGreaterThan(0)
  })
  it('reports transitions into unknown states', () => {
    const d = { ...endsIn01, transitions: { ...endsIn01.transitions, q0: { '0': 'q1', '1': 'ghost' } } }
    expect(validateDfa(d).join(' ')).toMatch(/ghost/)
  })
})

describe('step runner', () => {
  it('walks one symbol at a time and finishes accept or reject', () => {
    let run = initialRun(endsIn01, '01')
    expect(run).toMatchObject({ state: 'q0', index: 0, status: 'running' })
    run = step(endsIn01, run)
    expect(run).toMatchObject({ state: 'q1', index: 1, status: 'running' })
    run = step(endsIn01, run)
    expect(run).toMatchObject({ state: 'q2', index: 2, status: 'accept' })
    expect(step(endsIn01, run)).toBe(run)
  })
  it('rejects on a symbol outside the alphabet', () => {
    const run = step(endsIn01, initialRun(endsIn01, '2'))
    expect(run.status).toBe('reject')
    expect(run.message).toMatch(/alphabet/i)
  })
  it('decides an empty input immediately', () => {
    expect(initialRun(endsIn01, '').status).toBe('reject')
  })
})

describe('toMermaid', () => {
  it('draws start, accept and edge labels', () => {
    const text = toMermaid(endsIn01)
    expect(text.startsWith('stateDiagram-v2')).toBe(true)
    expect(text).toContain('[*] --> s0')
    expect(text).toContain('s2 --> [*]')
    expect(text).toContain('s0 --> s1: 0')
    expect(text).toContain('s0 --> s0: 1')
  })
  it('merges symbols sharing an edge', () => {
    const d = { states: ['a'], alphabet: ['0', '1'], start: 'a', accept: [], transitions: { a: { '0': 'a', '1': 'a' } } }
    expect(toMermaid(d)).toContain('s0 --> s0: 0, 1')
  })
})
