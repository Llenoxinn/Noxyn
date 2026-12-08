// Pure DFA logic for the CMSC 141 simulator. No React here.

export interface Dfa {
  states: string[]
  alphabet: string[]
  start: string
  accept: string[]
  /** transitions[state][symbol] = next state */
  transitions: Record<string, Record<string, string>>
}

/** Binary strings ending in 01. */
export const endsIn01: Dfa = {
  states: ['q0', 'q1', 'q2'],
  alphabet: ['0', '1'],
  start: 'q0',
  accept: ['q2'],
  transitions: {
    q0: { '0': 'q1', '1': 'q0' },
    q1: { '0': 'q1', '1': 'q2' },
    q2: { '0': 'q1', '1': 'q0' },
  },
}

/** Returns human-readable problems; empty means the machine is complete and deterministic. */
export function validateDfa(d: Dfa): string[] {
  const errors: string[] = []
  if (d.states.length === 0) errors.push('Add at least one state.')
  if (new Set(d.states).size !== d.states.length) errors.push('Duplicate state names.')
  if (d.alphabet.length === 0) errors.push('Add at least one alphabet symbol.')
  if (d.alphabet.some((s) => [...s].length !== 1)) errors.push('Each alphabet symbol must be a single character.')
  if (new Set(d.alphabet).size !== d.alphabet.length) errors.push('Duplicate alphabet symbols.')
  if (!d.states.includes(d.start)) errors.push('The start state must be one of the states.')
  for (const a of d.accept) if (!d.states.includes(a)) errors.push(`Accept state "${a}" is not a state.`)
  for (const s of d.states) {
    for (const c of d.alphabet) {
      const to = d.transitions[s]?.[c]
      if (to === undefined || to === '') errors.push(`Missing transition: ${s} on "${c}".`)
      else if (!d.states.includes(to)) errors.push(`Transition ${s} on "${c}" goes to unknown state "${to}".`)
    }
  }
  return errors
}

export interface DfaRun {
  input: string
  state: string
  /** Number of symbols consumed. */
  index: number
  status: 'running' | 'accept' | 'reject'
  message?: string
}

function settle(d: Dfa, input: string, state: string, index: number): DfaRun {
  if (index >= [...input].length) return { input, state, index, status: d.accept.includes(state) ? 'accept' : 'reject' }
  return { input, state, index, status: 'running' }
}

export function initialRun(d: Dfa, input: string): DfaRun {
  return settle(d, input, d.start, 0)
}

export function step(d: Dfa, run: DfaRun): DfaRun {
  if (run.status !== 'running') return run
  const symbol = [...run.input][run.index]
  const next = d.transitions[run.state]?.[symbol]
  if (!d.alphabet.includes(symbol) || next === undefined) {
    return { ...run, index: run.index + 1, status: 'reject', message: `"${symbol}" is not in the alphabet.` }
  }
  return settle(d, run.input, next, run.index + 1)
}

export function accepts(d: Dfa, input: string): boolean {
  let run = initialRun(d, input)
  while (run.status === 'running') run = step(d, run)
  return run.status === 'accept'
}

/** Mermaid stateDiagram-v2 text. Ids are s0..sn so odd state names cannot break the syntax. */
export function toMermaid(d: Dfa): string {
  const id = (s: string) => `s${d.states.indexOf(s)}`
  const lines = ['stateDiagram-v2', '  direction LR']
  d.states.forEach((s, i) => lines.push(`  state "${s.replace(/"/g, "'")}" as s${i}`))
  if (d.states.includes(d.start)) lines.push(`  [*] --> ${id(d.start)}`)
  for (const s of d.states) {
    const byTarget = new Map<string, string[]>()
    for (const c of d.alphabet) {
      const to = d.transitions[s]?.[c]
      if (to && d.states.includes(to)) byTarget.set(to, [...(byTarget.get(to) ?? []), c])
    }
    for (const [to, symbols] of byTarget) lines.push(`  ${id(s)} --> ${id(to)}: ${symbols.join(', ')}`)
  }
  for (const a of d.accept) if (d.states.includes(a)) lines.push(`  ${id(a)} --> [*]`)
  return lines.join('\n')
}
