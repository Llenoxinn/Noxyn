import { describe, expect, it } from 'vitest'
import { feedback } from './practice'

describe('feedback', () => {
  it('praises a correct answer', () => {
    expect(feedback({ correct: true, counterexample: null, acceptedBy: null, wrong: null, missing: null })).toEqual(['Correct.'])
  })

  it('gives the counterexample for a wrong regex', () => {
    expect(feedback({ correct: false, counterexample: 'ab', acceptedBy: 'yours', wrong: null, missing: null }))
      .toEqual(['Not quite. Your regex accepts ab, but the DFA rejects it.'])
    expect(feedback({ correct: false, counterexample: '', acceptedBy: 'expected', wrong: null, missing: null }))
      .toEqual(['Not quite. The DFA accepts ε (the empty string), but your regex rejects it.'])
  })

  it('explains wrong and missing keys', () => {
    expect(feedback({ correct: false, counterexample: null, acceptedBy: null, wrong: [{ key: ['A', 'B'], reason: 'not minimal' }], missing: 2 }))
      .toEqual(['{A, B} is not minimal.', '2 candidate keys are missing.'])
    expect(feedback({ correct: false, counterexample: null, acceptedBy: null, wrong: [], missing: 1 }))
      .toEqual(['1 candidate key is missing.'])
  })
})
