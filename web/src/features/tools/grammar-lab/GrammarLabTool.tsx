import { useState } from 'react'
import { Badge, Button, Card, Input, Spinner, Textarea } from '../../../components/ui'
import { StateTable } from '../theory/MachineView'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { GrammarResult, ParseTree } from '../theory/theoryApi'
import { addEpsilon, ruleLines, treeText } from './grammarLab'

const EXAMPLE = { grammar: 'S -> aSb | ε', input: 'aabb' }

const NOTES: Record<string, string> = {
  Original: 'The grammar as entered. The first left side is the start symbol.',
  START: 'If the start symbol appears on a right side, a new start symbol takes its place.',
  DEL: 'Rules to ε are removed. Each rule gets copies that leave out symbols that can vanish.',
  UNIT: 'Rules like A → B are removed. A gets every other rule of each B it reaches.',
  TERM: 'In rules of two or more symbols, each terminal a is replaced by a new <a> → a.',
  BIN: 'Rules longer than two symbols become a chain of two-symbol rules. This is Chomsky normal form.',
}

function TreeView({ tree }: { tree: ParseTree }) {
  return (
    <li>
      <span className="tool__mono">{tree.symbol}</span>
      {tree.children.length > 0 && (
        <ul>
          {tree.children.map((child, i) => <TreeView key={i} tree={child} />)}
        </ul>
      )}
    </li>
  )
}

function Results({ data, input }: { data: GrammarResult; input: string }) {
  const n = input.length
  return (
    <>
      <Card className="tool__section">
        <h2>2. Chomsky normal form, step by step</h2>
        <ol className="grammar-steps">
          {data.steps.map((step) => (
            <li key={step.name}>
              <h3>{step.name}</h3>
              <p className="tool__muted">{NOTES[step.name]}</p>
              <pre className="tool__mono grammar-rules">{ruleLines(step.rules).join('\n')}</pre>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="tool__section">
        <h2>3. CYK table</h2>
        <p className="tool__muted">
          Row k lists, for each position, the nonterminals that derive the k characters starting there. The input is accepted
          when the top cell holds the start symbol.
        </p>
        {n === 0 ? (
          <p>The input is empty, so CYK checks for a start rule to ε instead of a table.</p>
        ) : (
          <StateTable
            caption="CYK table"
            headings={['Length', ...[...input].map((c, i) => `${i + 1}: ${c}`)]}
            rows={data.table.map((row, k) => [
              String(k + 1),
              ...Array.from({ length: n }, (_, i) => (i < row.length ? (row[i].length ? row[i].join(', ') : '∅') : '')),
            ])}
          />
        )}
        <p role="status">
          {data.accepted ? <Badge>Accepted</Badge> : <Badge>Rejected</Badge>} {input === '' ? 'the empty string' : <code>{input}</code>}
        </p>
      </Card>

      {data.tree && (
        <Card className="tool__section">
          <h2>4. Parse tree</h2>
          <p className="tool__mono theory-break">{treeText(data.tree)}</p>
          <ul className="grammar-tree" aria-label="Parse tree">
            <TreeView tree={data.tree} />
          </ul>
        </Card>
      )}
    </>
  )
}

export default function GrammarLabTool() {
  const [form, setForm] = useState(EXAMPLE)
  const [request, setRequest] = useState(EXAMPLE)
  const { data, error, isFetching, refetch } = useTheory<GrammarResult>('grammar/parse', request)
  const { fields, general } = theoryErrors(error)

  const parse = (e: React.FormEvent) => {
    e.preventDefault()
    if (form.grammar === request.grammar && form.input === request.input) void refetch()
    else setRequest(form)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>1. Grammar and input</h2>
        <form className="tool__section" onSubmit={parse}>
          <Textarea
            label="Grammar"
            hint="One rule per line, like S -> aSb | ε. Capital letters are nonterminals; any other character is a terminal. Up to 30 productions."
            error={fields.grammar}
            value={form.grammar}
            rows={5}
            onChange={(e) => setForm({ ...form, grammar: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <Input
            label="Input string"
            hint="Leave empty to test the empty string. Up to 30 characters."
            error={fields.input}
            value={form.input}
            maxLength={30}
            onChange={(e) => setForm({ ...form, input: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Parse</Button>
            <Button onClick={() => setForm({ ...form, grammar: addEpsilon(form.grammar) })}>Add ε</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
      </Card>
      {!data && !error && <Spinner label="Parsing" />}
      {data && !error && <Results data={data} input={request.input} />}
    </div>
  )
}
