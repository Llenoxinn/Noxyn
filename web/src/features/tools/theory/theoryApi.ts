// Requests and types shared by the theory tools. Mirrors TheoryEndpoints.cs.
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, ApiError } from '../../../api/client'

export interface NfaEdge {
  from: number
  /** null is an ε edge. */
  symbol: string | null
  to: number
}

export interface Nfa {
  start: number
  accept: number
  edges: NfaEdge[]
}

export interface DfaState {
  /** The states this one stands for: NFA states in `dfa`, DFA states in `minimal`. */
  members: number[]
  accepting: boolean
  dead: boolean
  /** One target per alphabet symbol, in alphabet order. */
  next: number[]
}

export interface CompileResult {
  alphabet: string[]
  parsed: string
  nfa: Nfa
  dfa: DfaState[]
  /** For each minimization round, the group number of every DFA state. */
  rounds: number[][]
  minimal: DfaState[]
}

export interface CompareResult {
  equivalent: boolean
  /** A shortest string that only `acceptedBy` accepts. '' is the empty string; null when equivalent. */
  counterexample: string | null
  acceptedBy: 'first' | 'second' | null
  /** The first pairs of minimal DFA states the search visited. */
  visits: { word: string; first: number; second: number; firstAccepts: boolean; secondAccepts: boolean }[]
  visitCount: number
}

/** Posts to a theory endpoint. The same input always gives the same answer, so results are cached. */
export function useTheory<T>(path: string, body: object) {
  return useQuery({
    queryKey: ['theory', path, body],
    queryFn: () => api<T>(`/theory/${path}`, { method: 'POST', body }),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  })
}

/** Splits a failed request into field errors and, when there are none, one general message. */
export function theoryErrors(error: Error | null): { fields: Record<string, string>; general: string | null } {
  const fields = error instanceof ApiError ? error.fieldErrors : {}
  const general = error && Object.keys(fields).length === 0 ? 'Could not reach the API. Check that it is running, then try again.' : null
  return { fields, general }
}

/** Attribute lists keep the order the attributes were entered. */
export interface Dependency {
  left: string[]
  right: string[]
}

export interface AnalyzeResult {
  /** The closure of each single attribute, with the dependencies that fired in order. */
  closures: { of: string[]; closure: string[]; steps: { dependency: Dependency; added: string[] }[] }[]
  keys: string[][]
  prime: string[]
  normalForm: '1NF' | '2NF' | '3NF' | 'BCNF'
  /** A dependency that breaks the next normal form up; null at BCNF. */
  violation: Dependency | null
  /** keyAdded: the last relation was added only to hold a candidate key. */
  synthesis: { relations: string[][]; keyAdded: boolean }
  bcnf: {
    relations: string[][]
    steps: { relation: string[]; violation: Dependency; first: string[]; second: string[] }[]
    /** Dependencies that no relation (or combination of them) can check any more. */
    lost: Dependency[]
  }
}

export interface FloatResult {
  format: 'single' | 'double'
  hex: string
  sign: 0 | 1
  exponentBits: string
  fractionBits: string
  /** The stored (biased) exponent field. */
  exponent: number
  bias: number
  /** The power of two actually used; 1 − bias for zero and subnormals. */
  unbiased: number
  kind: 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan'
  /** The stored value written out in full, with no rounding. */
  exact: string
}

/** An empty `right` is ε. */
export interface Rule {
  left: string
  right: string[]
}

/** A tree with no children is a terminal (or ε). */
export interface ParseTree {
  symbol: string
  children: ParseTree[]
}

export interface GrammarResult {
  /** Original, START, DEL, UNIT, TERM, BIN: the last one is in Chomsky normal form. */
  steps: { name: string; start: string; rules: Rule[] }[]
  /** table[length - 1][i]: the nonterminals that derive the substring of that length starting at i. */
  table: string[][][]
  accepted: boolean
  tree: ParseTree | null
}

export type PracticeKind = 'regex' | 'keys'

/** A regex exercise fills alphabet and states (a minimal DFA); a keys exercise fills attributes and dependencies. */
export interface PracticeExercise {
  kind: PracticeKind
  seed: number
  alphabet: string[] | null
  states: DfaState[] | null
  attributes: string[] | null
  dependencies: Dependency[] | null
}

/** Regex answers fill counterexample and acceptedBy; key answers fill wrong and missing. */
export interface PracticeResult {
  correct: boolean
  /** '' is the empty string. */
  counterexample: string | null
  acceptedBy: 'yours' | 'expected' | null
  wrong: { key: string[]; reason: 'not a superkey' | 'not minimal' }[] | null
  missing: number | null
}

/** A Turing machine configuration. `head` is an index into `tape`; blank cells are _. */
export interface TuringConfig {
  state: string
  tape: string
  head: number
}

export interface TuringResult {
  status: 'accepted' | 'rejected' | 'step-limit'
  /** Why a rejected run stopped. */
  reason: string
  /** Every step taken, even when `trace` was cut short. */
  steps: number
  /** True when `trace` holds only the first configurations of a longer run. */
  truncated: boolean
  trace: TuringConfig[]
  final: TuringConfig
}
