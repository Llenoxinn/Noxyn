import '../theory/theory.css'
import { useState } from 'react'
import { Badge, Button, Card, Input, SegmentedControl, Spinner } from '../../../components/ui'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { FloatResult } from '../theory/theoryApi'
import { formula } from './float'

type From = 'decimal' | 'hex'

function FloatCard({ f }: { f: FloatResult }) {
  const title = f.format === 'single' ? 'Single (32 bits)' : 'Double (64 bits)'
  return (
    <Card className="tool__section">
      <h2>{title}</h2>
      <div role="group" className="float-bits tool__mono" aria-label={`${f.format} bits: sign ${f.sign}, exponent ${f.exponentBits}, fraction ${f.fractionBits}`}>
        <span className="float-bits__sign">{f.sign}</span>
        <span className="float-bits__exponent">{f.exponentBits}</span>
        <span className="float-bits__fraction">{f.fractionBits}</span>
      </div>
      <dl className="float-fields">
        <dt>Hex</dt>
        <dd className="tool__mono">{f.hex}</dd>
        <dt>Sign</dt>
        <dd>{f.sign} ({f.sign ? 'negative' : 'positive'})</dd>
        <dt>Exponent</dt>
        <dd>{f.exponent} stored, bias {f.bias}</dd>
        <dt>Kind</dt>
        <dd><Badge>{f.kind}</Badge></dd>
      </dl>
      <p className="theory-break tool__mono">{formula(f)}</p>
      <p className="theory-break">
        Exact stored value: <span className="tool__mono">{f.exact}</span>
      </p>
    </Card>
  )
}

export default function FloatTool() {
  const [from, setFrom] = useState<From>('decimal')
  const [text, setText] = useState('-6.25')
  const [input, setInput] = useState({ value: '-6.25', from: 'decimal' as From })
  const { data, error, isFetching, refetch } = useTheory<FloatResult[]>('float/inspect', input)
  const { fields, general } = theoryErrors(error)

  const inspect = (e: React.FormEvent) => {
    e.preventDefault()
    if (text === input.value && from === input.from) void refetch()
    else setInput({ value: text, from })
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>Number</h2>
        <SegmentedControl
          label="Read as"
          value={from}
          onChange={setFrom}
          options={[{ value: 'decimal', label: 'Decimal' }, { value: 'hex', label: 'Hex' }]}
        />
        <form className="tool__section" onSubmit={inspect}>
          <Input
            label={from === 'decimal' ? 'Decimal' : 'Hex'}
            hint={from === 'decimal' ? 'Like -6.25, 0.1, 1e-45, Infinity or NaN.' : '8 hex digits for a single, 16 for a double.'}
            error={fields.value ?? fields.from}
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            className="tool__mono"
          />
          <div className="tool__row">
            <Button type="submit" variant="primary" loading={isFetching}>Inspect</Button>
          </div>
        </form>
        {general && <p role="alert" className="tool__problems">{general}</p>}
      </Card>
      {!data && !error && <Spinner label="Inspecting" />}
      {data && !error && data.map((f) => <FloatCard key={f.format} f={f} />)}
    </div>
  )
}
