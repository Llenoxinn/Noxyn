import { useState } from 'react'
import { Button, Card, Input, Spinner } from '../../../components/ui'
import { MermaidBlock } from '../../notes/MermaidBlock'
import '../tools.css'
import '../theory/theory.css'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { CompileResult, DfaState, Nfa } from '../theory/theoryApi'
import { dfaEdges, groups, nfaEdges, setOf, toMermaid } from './regexLab'

const MAX_DRAWN = 30
const MAX_ROWS = 100

function Diagram({ states, source }: { states: number; source: string }) {
  if (states > MAX_DRAWN) return <p className="tool__muted">{states} states is too many to draw. Use the table.</p>
  return (
    <figure className="theory-diagram" tabIndex={0} aria-label="State diagram, scrolls sideways" style={{ '--states': states } as React.CSSProperties}>
      <MermaidBlock code={source} />
    </figure>
  )
}

function StateTable({ caption, headings, rows }: { caption: string; headings: string[]; rows: string[][] }) {
  return (
    <div className="tool__scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="tool-table">
        <caption className="tool__muted" style={{ textAlign: 'left', paddingBottom: 'var(--space-2)' }}>
          {caption}
          {rows.length > MAX_ROWS && ` (first ${MAX_ROWS} of ${rows.length} states)`}
        </caption>
        <thead>
          <tr>{headings.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, MAX_ROWS).map(([state, ...cells]) => (
            <tr key={state}>
              <th scope="row" className="tool__mono">{state}</th>
              {cells.map((cell, i) => <td key={i} className="tool-table__cell">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const kind = (start: boolean, accepting: boolean, dead: boolean) =>
  [start && 'start', accepting && 'accepting', dead && 'dead'].filter(Boolean).join(', ')

function NfaStage({ nfa, alphabet }: { nfa: Nfa; alphabet: string[] }) {
  const count = nfa.accept + 1 // the accept state always has the highest number
  const targets = (state: number, symbol: string | null) =>
    setOf('q', nfa.edges.filter((e) => e.from === state && e.symbol === symbol).map((e) => e.to))

  return (
    <Card className="tool__section">
      <h2>2. NFA (Thompson construction)</h2>
      <p className="tool__muted">Each part of the regex becomes a small machine. ε arrows connect them without reading a symbol.</p>
      <Diagram states={count} source={toMermaid('q', count, (i) => i === nfa.accept, () => false, nfaEdges(nfa))} />
      <StateTable
        caption="NFA transition table"
        headings={['State', 'Kind', ...alphabet, 'ε']}
        rows={Array.from({ length: count }, (_, i) => [
          `q${i}`,
          kind(i === nfa.start, i === nfa.accept, false),
          ...alphabet.map((symbol) => targets(i, symbol)),
          targets(i, null),
        ])}
      />
    </Card>
  )
}

function DfaTable({ name, prefix, membersOf, membersHeading, states, alphabet }: {
  name: string
  prefix: string
  membersOf: string
  membersHeading: string
  states: DfaState[]
  alphabet: string[]
}) {
  return (
    <>
      <Diagram
        states={states.length}
        source={toMermaid(prefix, states.length, (i) => states[i].accepting, (i) => states[i].dead, dfaEdges(alphabet, states))}
      />
      <StateTable
        caption={`${name} transition table`}
        headings={['State', membersHeading, 'Kind', ...alphabet]}
        rows={states.map((s, i) => [
          `${prefix}${i}`,
          setOf(membersOf, s.members),
          kind(i === 0, s.accepting, s.dead),
          ...s.next.map((to) => `${prefix}${to}`),
        ])}
      />
    </>
  )
}

export default function RegexLabTool() {
  const [text, setText] = useState('(0|1)*01')
  const [regex, setRegex] = useState(text)
  const { data, error, isFetching, refetch } = useTheory<CompileResult>('regex/compile', { regex })
  const { fields, general } = theoryErrors(error)

  const compile = (e: React.FormEvent) => {
    e.preventDefault()
    if (text === regex) void refetch() // a retry after a failed request
    else setRegex(text)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>1. Regex</h2>
        <form className="tool__section" onSubmit={compile}>
          <Input
            label="Regex"
            hint="Use | for or, * for zero or more, + for one or more, ? for optional, ( ), ε and ∅. Any other character is a symbol. Spaces are ignored."
            error={fields.regex}
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Compile</Button>
            <Button onClick={() => setText(text + 'ε')}>Add ε</Button>
            <Button onClick={() => setText(text + '∅')}>Add ∅</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
        {data && !error && (
          <p className="theory-break">Read as <code>{data.parsed}</code></p>
        )}
      </Card>

      {!data && !error && <Spinner label="Compiling" />}
      {data && !error && (
        <>
          <NfaStage nfa={data.nfa} alphabet={data.alphabet} />
          <Card className="tool__section">
            <h2>3. DFA (subset construction)</h2>
            <p className="tool__muted">Each state is the set of NFA states the machine could be in. A double ring accepts. A dashed ring is dead: it rejects and has no way out.</p>
            <DfaTable name="DFA" prefix="D" membersOf="q" membersHeading="NFA states" states={data.dfa} alphabet={data.alphabet} />
          </Card>
          <Card className="tool__section">
            <h2>4. Minimal DFA</h2>
            <p className="tool__muted">Start with accepting and non-accepting groups, then split any group whose states disagree on where a symbol leads.</p>
            <ol className="theory-rounds" aria-label="Minimization rounds">
              {data.rounds.map((round, i) => <li key={i}>{groups(round)}</li>)}
            </ol>
            <DfaTable name="Minimal DFA" prefix="M" membersOf="D" membersHeading="Merges" states={data.minimal} alphabet={data.alphabet} />
          </Card>
        </>
      )}
    </div>
  )
}
