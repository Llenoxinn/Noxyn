import { useState } from 'react'
import { Badge, Button, Card, Input, Spinner, Textarea } from '../../../components/ui'
import { StateTable } from '../theory/MachineView'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { TuringResult } from '../theory/theoryApi'
import { outcomeText, tapeCells } from './turingLab'

/** Accepts a^n b^n: each a is crossed out as X, then one b as Y, until no a is left. */
const EXAMPLE = {
  rules: [
    'q0, a -> q1, X, R',
    'q0, Y -> q3, Y, R',
    'q0, _ -> qa, _, S',
    'q1, a -> q1, a, R',
    'q1, Y -> q1, Y, R',
    'q1, b -> q2, Y, L',
    'q2, a -> q2, a, L',
    'q2, Y -> q2, Y, L',
    'q2, X -> q0, X, R',
    'q3, Y -> q3, Y, R',
    'q3, _ -> qa, _, S',
  ].join('\n'),
  accept: 'qa',
  reject: 'qr',
  input: 'aabb',
}

/** Steps through the trace the API returned: no more requests. */
function Run({ data }: { data: TuringResult }) {
  const [index, setIndex] = useState(0)
  const last = data.trace.length - 1
  const config = data.trace[index]
  const done = index === last
  return (
    <Card className="tool__section">
      <h2>2. Run</h2>
      <div className="tool__row">
        <Button onClick={() => index > 0 && setIndex(index - 1)} aria-disabled={index === 0}>Back</Button>
        <Button variant="primary" onClick={() => !done && setIndex(index + 1)} aria-disabled={done}>Step</Button>
        <Button onClick={() => !done && setIndex(last)} aria-disabled={done}>Run</Button>
        <Button onClick={() => index > 0 && setIndex(0)} aria-disabled={index === 0}>Reset</Button>
      </div>
      <p role="status" data-testid="progress">
        Step {index} of {data.steps}, state <code>{config.state}</code>
        {done && !data.truncated && <> <Badge>{data.status === 'step-limit' ? 'Step limit' : data.status === 'accepted' ? 'Accepted' : 'Rejected'}</Badge></>}
      </p>
      <div className="turing-tape" tabIndex={0} role="region" aria-label={`Tape, head on cell ${config.head + 1}`}>
        <ul className="turing-cells">
          {tapeCells(config).map((cell, i) => (
            <li key={i} className={cell.head ? 'turing-cell turing-cell--head' : 'turing-cell'} aria-current={cell.head || undefined}>
              {cell.symbol}
            </li>
          ))}
        </ul>
      </div>
      <p>{outcomeText(data)}</p>
      {data.truncated && (
        <p className="tool__muted">The run was longer than the {data.trace.length} configurations kept, so stepping ends there. The final configuration is below.</p>
      )}
      {data.truncated && (
        <p className="tool__mono theory-break">Final: {data.final.state}, tape {data.final.tape}, head at {data.final.head + 1}</p>
      )}
      <div className="turing-trace" tabIndex={0} role="region" aria-label="Trace of configurations">
        <StateTable
          caption="Configurations so far"
          headings={['Step', 'State', 'Tape', 'Head']}
          rows={data.trace.slice(0, index + 1).map((c, i) => [String(i), c.state, c.tape, String(c.head + 1)])}
        />
      </div>
    </Card>
  )
}

export default function TuringTool() {
  const [form, setForm] = useState(EXAMPLE)
  const [request, setRequest] = useState(EXAMPLE)
  const { data, error, isFetching, isPlaceholderData, refetch } = useTheory<TuringResult>('turing/run', request)
  const { fields, general } = theoryErrors(error)

  const load = (e: React.FormEvent) => {
    e.preventDefault()
    if (JSON.stringify(form) === JSON.stringify(request)) void refetch()
    else setRequest(form)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>1. Machine and input</h2>
        <form className="tool__section" onSubmit={load}>
          <Textarea
            label="Rules"
            hint="One rule per line: state, read -> next state, write, move (L, R or S). _ is blank. The first rule's state is the start state. A missing rule stops and rejects. Up to 100 rules."
            error={fields.rules}
            value={form.rules}
            rows={8}
            onChange={(e) => setForm({ ...form, rules: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Input label="Accept state" error={fields.accept} value={form.accept} onChange={(e) => setForm({ ...form, accept: e.target.value })} spellCheck={false} autoCapitalize="off" className="tool__mono" />
            <Input label="Reject state" error={fields.reject} value={form.reject} onChange={(e) => setForm({ ...form, reject: e.target.value })} spellCheck={false} autoCapitalize="off" className="tool__mono" />
          </div>
          <Input
            label="Input"
            hint="Leave empty for a blank tape. Up to 100 characters. A run stops at 10,000 steps."
            error={fields.input}
            value={form.input}
            maxLength={100}
            onChange={(e) => setForm({ ...form, input: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Load machine</Button>
            <Button onClick={() => setForm(EXAMPLE)}>Example: aⁿbⁿ</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
      </Card>
      {(!data || isPlaceholderData) && !error && <Spinner label="Running" />}
      {data && !isPlaceholderData && !error && <Run key={JSON.stringify(request)} data={data} />}
    </div>
  )
}
