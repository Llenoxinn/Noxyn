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
