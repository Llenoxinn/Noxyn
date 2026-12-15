import { useState } from 'react'
import { Badge, Button, Card, Input, Spinner } from '../../../components/ui'
import { StateTable } from '../theory/MachineView'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { CompareResult } from '../theory/theoryApi'

const FIELDS = [['first', 'First regex'], ['second', 'Second regex']] as const

const state = (number: number, accepts: boolean) => `M${number}, ${accepts ? 'accepts' : 'rejects'}`

/** Checks whether two regexes describe the same language. */
export function ComparePanel() {
  const [text, setText] = useState({ first: '(a|b)*', second: '(a*b*)*' })
  const [submitted, setSubmitted] = useState(text)
  const { data, error, isFetching, refetch } = useTheory<CompareResult>('regex/compare', submitted)
  const { fields, general } = theoryErrors(error)

  const compare = (e: React.FormEvent) => {
    e.preventDefault()
    if (text === submitted) void refetch() // a retry after a failed request
    else setSubmitted(text)
  }

  return (
    <>
      <Card className="tool__section">
        <h2>Two regexes</h2>
        <form className="tool__section" onSubmit={compare}>
          {FIELDS.map(([field, label]) => (
            <Input
              key={field}
              label={label}
              error={fields[field]}
              value={text[field]}
              maxLength={200}
              onChange={(e) => setText({ ...text, [field]: e.target.value })}
              spellCheck={false}
              autoCapitalize="off"
              className="tool__mono"
            />
          ))}
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Compare</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
        {data && !error && (
          <p role="status" className="theory-break">
            {data.equivalent ? (
              <><Badge tone="success">Equivalent</Badge> Both regexes accept exactly the same strings.</>
            ) : (
              <>
                <Badge tone="warning">Not equivalent</Badge> Only the {data.acceptedBy} regex accepts{' '}
                {data.counterexample ? <code>{data.counterexample}</code> : 'ε (the empty string)'}.
                {data.counterexample && ' No shorter string tells them apart.'}
              </>
            )}
          </p>
        )}
      </Card>

      {!data && !error && <Spinner label="Comparing" />}
      {data && !error && (
        <Card className="tool__section">
          <h2>Pairs checked</h2>
          <p className="tool__muted">
            Both minimal DFAs read the same string side by side, shortest strings first. The search stops at the first pair where only one accepts, or when no new pair is left.
          </p>
          <StateTable
            caption={data.visitCount > data.visits.length ? `First ${data.visits.length} of ${data.visitCount} pairs` : `All ${data.visitCount} pairs`}
            headings={['String', 'First DFA', 'Second DFA']}
            rows={data.visits.map((v) => [v.word || 'ε', state(v.first, v.firstAccepts), state(v.second, v.secondAccepts)])}
          />
        </Card>
      )}
    </>
  )
}
