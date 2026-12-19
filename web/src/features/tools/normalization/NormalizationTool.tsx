import { useState } from 'react'
import { Badge, Button, Card, Input, Spinner, Textarea } from '../../../components/ui'
import { StateTable } from '../theory/MachineView'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { AnalyzeResult } from '../theory/theoryApi'
import { depText, setText } from './normalization'

const EXAMPLE = { attributes: 'Street, City, Zip', dependencies: 'Street, City -> Zip\nZip -> City' }

const NEXT: Record<AnalyzeResult['normalForm'], string> = {
  '1NF': '2NF: a non-prime attribute depends on only part of a key',
  '2NF': '3NF: the left side is not a superkey and the right side is not prime',
  '3NF': 'BCNF: the left side is not a superkey',
  BCNF: '',
}

function Results({ data }: { data: AnalyzeResult }) {
  return (
    <>
      <Card className="tool__section">
        <h2>2. Closures</h2>
        <p className="tool__muted">Start with one attribute and keep adding the right side of any dependency whose left side is already in.</p>
        <StateTable
          caption="Attribute closures"
          headings={['Start', 'Closure', 'Dependencies used']}
          rows={data.closures.map((c) => [
            `${setText(c.of)}⁺`,
            setText(c.closure),
            c.steps.map((s) => depText(s.dependency)).join('; ') || 'none',
          ])}
        />
      </Card>

      <Card className="tool__section">
        <h2>3. Keys and normal form</h2>
        <p>
          Candidate keys: <span className="tool__mono">{data.keys.map(setText).join(', ')}</span>
        </p>
        <p>
          Prime attributes: <span className="tool__mono">{setText(data.prime)}</span>
        </p>
        <p>
          Highest normal form: <Badge>{data.normalForm}</Badge>
        </p>
        {data.violation && (
          <p className="theory-break">
            Not {NEXT[data.normalForm]}: <span className="tool__mono">{depText(data.violation)}</span>
          </p>
        )}
      </Card>

      <Card className="tool__section">
        <h2>4. 3NF synthesis</h2>
        <p className="tool__muted">One relation per left side of the minimal cover. It keeps every dependency.</p>
        <ul aria-label="3NF relations" className="tool__mono">
          {data.synthesis.relations.map((r, i) => (
            <li key={i}>
              R{i + 1}{setText(r).replace(/^\{/, '(').replace(/\}$/, ')')}
              {data.synthesis.keyAdded && i === data.synthesis.relations.length - 1 && ' (added to hold a key)'}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="tool__section">
        <h2>5. BCNF decomposition</h2>
        <p className="tool__muted">Split on a dependency whose left side is not a superkey, until none is left.</p>
        {data.bcnf.steps.length === 0 ? (
          <p>Already in BCNF, so nothing to split.</p>
        ) : (
          <ol aria-label="BCNF splits" className="theory-break">
            {data.bcnf.steps.map((s, i) => (
              <li key={i}>
                <span className="tool__mono">{setText(s.relation)}</span> breaks on{' '}
                <span className="tool__mono">{depText(s.violation)}</span>, so it becomes{' '}
                <span className="tool__mono">{setText(s.first)}</span> and <span className="tool__mono">{setText(s.second)}</span>.
              </li>
            ))}
          </ol>
        )}
        <p>
          Result: <span className="tool__mono">{data.bcnf.relations.map(setText).join(', ')}</span>
        </p>
        {data.bcnf.lost.length > 0 ? (
          <p role="status" className="theory-break">
            Lost dependencies: <span className="tool__mono">{data.bcnf.lost.map(depText).join('; ')}</span>. No relation can check them any more.
          </p>
        ) : (
          <p>No dependency is lost.</p>
        )}
      </Card>
    </>
  )
}

export default function NormalizationTool() {
  const [form, setForm] = useState(EXAMPLE)
  const [input, setInput] = useState(EXAMPLE)
  const { data, error, isFetching, refetch } = useTheory<AnalyzeResult>('fd/analyze', input)
  const { fields, general } = theoryErrors(error)

  const analyze = (e: React.FormEvent) => {
    e.preventDefault()
    if (form.attributes === input.attributes && form.dependencies === input.dependencies) void refetch()
    else setInput(form)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>1. Relation</h2>
        <form className="tool__section" onSubmit={analyze}>
          <Input
            label="Attributes"
            hint="Up to 10, separated by commas or spaces."
            error={fields.attributes}
            value={form.attributes}
            onChange={(e) => setForm({ ...form, attributes: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <Textarea
            label="Functional dependencies"
            hint="One per line, like A, B -> C. Up to 20."
            error={fields.dependencies}
            value={form.dependencies}
            rows={5}
            onChange={(e) => setForm({ ...form, dependencies: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Analyze</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
      </Card>
      {!data && !error && <Spinner label="Analyzing" />}
      {data && !error && <Results data={data} />}
    </div>
  )
}
