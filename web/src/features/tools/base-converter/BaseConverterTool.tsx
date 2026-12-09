import { useState } from 'react'
import { Card, Input, SegmentedControl } from '../../../components/ui'
import '../tools.css'
import { allBases, parseInBase, signExtend, twosComplement } from './baseConverter'
import type { Base, Bits } from './baseConverter'

const BASES: { value: string; label: string }[] = [
  { value: '2', label: 'Binary (2)' },
  { value: '8', label: 'Octal (8)' },
  { value: '10', label: 'Decimal (10)' },
  { value: '16', label: 'Hex (16)' },
]
const WIDTHS = [
  { value: '8', label: '8 bits' },
  { value: '16', label: '16 bits' },
  { value: '32', label: '32 bits' },
]

const NAMES: Record<Base, string> = { 2: 'Binary', 8: 'Octal', 10: 'Decimal', 16: 'Hexadecimal' }

export default function BaseConverterTool() {
  const [text, setText] = useState('-5')
  const [base, setBase] = useState<Base>(10)
  const [bits, setBits] = useState<Bits>(8)

  const value = parseInBase(text, base)
  const invalid = text.trim() !== '' && value === null
  const tc = value === null ? null : twosComplement(value, bits)

  return (
    <div className="tool">
      <Card className="tool__section">
        <div className="tool__row">
          <div className="tool__grow">
            <Input
              label="Number"
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              error={invalid ? `Not a valid base ${base} number.` : null}
              hint="A leading minus sign is allowed."
            />
          </div>
        </div>
        <SegmentedControl label="Input base" options={BASES} value={String(base)} onChange={(v) => setBase(Number(v) as Base)} />
      </Card>

      {value !== null && (
        <Card className="tool__section">
          <h2>All bases</h2>
          <dl className="conv-grid">
            {(Object.entries(allBases(value)) as [string, string][]).map(([b, out]) => (
              <div key={b} className="conv-out">
                <dt>{NAMES[Number(b) as Base]}</dt>
                <dd>{out}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {tc && (
        <Card className="tool__section">
          <h2>Two&apos;s complement</h2>
          <SegmentedControl label="Width" options={WIDTHS} value={String(bits)} onChange={(v) => setBits(Number(v) as Bits)} />
          <p className="tool__muted">
            {bits}-bit range: {tc.min.toString()} to {tc.max.toString()}
          </p>
          {tc.ok ? (
            <>
              <dl className="conv-grid">
                <div className="conv-out"><dt>Bit pattern</dt><dd>{tc.binary.replace(/(.{4})(?=.)/g, '$1 ')}</dd></div>
                <div className="conv-out"><dt>Hex</dt><dd>0x{tc.hex}</dd></div>
              </dl>
              <h3>Steps</h3>
              <ol className="conv-steps">{tc.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              {bits < 32 && (
                <>
                  <h3>Sign extension</h3>
                  <p className="tool__muted">Repeat the top bit to widen without changing the value.</p>
                  <dl className="conv-grid">
                    {([16, 32] as const).filter((w) => w > bits).map((w) => (
                      <div key={w} className="conv-out">
                        <dt>{w} bits</dt>
                        <dd>{signExtend(tc.binary, w).replace(/(.{4})(?=.)/g, '$1 ')}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </>
          ) : (
            <p role="alert" className="tool__problems" style={{ paddingLeft: 0 }}>{tc.error}</p>
          )}
        </Card>
      )}
    </div>
  )
}
