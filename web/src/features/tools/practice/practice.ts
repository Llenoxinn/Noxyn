// Turns a checked practice answer into sentences.
import type { PracticeResult } from '../theory/theoryApi'
import { setText } from '../normalization/normalization'

export function feedback(r: PracticeResult, alphabet: string[] = []): string[] {
  if (r.correct) return ['Correct.']
  if (r.counterexample !== null) {
    const word = r.counterexample === '' ? 'ε (the empty string)' : r.counterexample
    return [
      r.acceptedBy === 'yours'
        ? `Not quite. Your regex accepts ${word}, but the DFA rejects it${[...r.counterexample].some((c) => alphabet.length > 0 && !alphabet.includes(c)) ? ' (it uses a symbol the DFA has no transition for)' : ''}.`
        : `Not quite. The DFA accepts ${word}, but your regex rejects it.`,
    ]
  }
  const lines = (r.wrong ?? []).map((w) => `${setText(w.key)} is ${w.reason}.`)
  if (r.missing) lines.push(r.missing === 1 ? '1 candidate key is missing.' : `${r.missing} candidate keys are missing.`)
  return lines
}

/** A fresh seed for a new exercise. */
export const randomSeed = () => 1 + Math.floor(Math.random() * 999_999)
