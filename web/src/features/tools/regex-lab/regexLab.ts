// Pure text helpers for the regex lab. No React here.
import type { DfaState, Nfa } from '../theory/theoryApi'

export interface Edge {
  from: number
  to: number
  label: string
}

/** Groups labels that share an arrow, so each pair of states has one edge. */
function merge(edges: Edge[]): Edge[] {
  const byArrow = new Map<string, Edge>()
  for (const e of edges) {
    const key = `${e.from}-${e.to}`
    const known = byArrow.get(key)
    byArrow.set(key, known ? { ...known, label: `${known.label}, ${e.label}` } : e)
  }
  return [...byArrow.values()]
}

export const nfaEdges = (nfa: Nfa): Edge[] => merge(nfa.edges.map((e) => ({ from: e.from, to: e.to, label: e.symbol ?? 'ε' })))

export const dfaEdges = (alphabet: string[], states: DfaState[]): Edge[] =>
  merge(states.flatMap((s, from) => s.next.map((to, i) => ({ from, to, label: alphabet[i] }))))

export const setOf = (prefix: string, states: number[]) =>
  states.length === 0 ? '∅' : `{${[...states].sort((a, b) => a - b).map((s) => prefix + s).join(', ')}}`

/** [0, 1, 0] means states 0 and 2 are in group 0: "{D0, D2} {D1}". */
export function groups(numbers: number[]): string {
  const members: number[][] = []
  numbers.forEach((group, state) => (members[group] ??= []).push(state))
  return members.map((m) => setOf('D', m)).join(' ')
}

/** Mermaid reads #34; as the character with code 34, so no symbol can break the syntax. */
const escape = (label: string) => label.replace(/[^\p{L}\p{N}, ]/gu, (c) => `#${c.codePointAt(0)};`)

/** Flowchart text. State 0 is the start, accepting states get a double ring, dead ones a dashed ring. */
export function toMermaid(
  prefix: string,
  count: number,
  isAccepting: (state: number) => boolean,
  isDead: (state: number) => boolean,
  edges: Edge[],
): string {
  const states = Array.from({ length: count }, (_, i) => i)
  return [
    'flowchart LR',
    '  start(( )) --> s0',
    ...states.map((i) => (isAccepting(i) ? `  s${i}((("${prefix}${i}")))` : `  s${i}(("${prefix}${i}"))`)),
    ...edges.map((e) => `  s${e.from} -->|"${escape(e.label)}"| s${e.to}`),
    '  classDef dead stroke-dasharray: 4 4',
    ...states.filter(isDead).map((i) => `  class s${i} dead`),
  ].join('\n')
}
