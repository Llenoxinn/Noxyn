import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Checkbox, Input, Select } from '../../../components/ui'
import '../tools.css'
import { endsIn01, initialRun, step, toMermaid, validateDfa } from './dfa'
import type { Dfa, DfaRun } from './dfa'

const splitList = (text: string) => [...new Set(text.split(/[,\s]+/).filter(Boolean))]

function Diagram({ source }: { source: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { default: mermaid } = await import('mermaid') // lazy: only when the panel is open
        const dark = document.documentElement.dataset.theme
          ? document.documentElement.dataset.theme === 'dark'
          : window.matchMedia?.('(prefers-color-scheme: dark)').matches
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral' })
        const { svg } = await mermaid.render(`dfa-${Math.random().toString(36).slice(2)}`, source)
        if (!cancelled && host.current) {
          host.current.innerHTML = svg
          setError(null)
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not draw the diagram.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [source])

  return (
    <>
      {error && <p role="alert" className="tool__problems">{error}</p>}
      <div ref={host} className="dfa-diagram" role="img" aria-label="State diagram of the automaton" />
    </>
  )
}

export default function DfaTool() {
  const [dfa, setDfa] = useState<Dfa>(endsIn01)
  const [statesText, setStatesText] = useState(endsIn01.states.join(', '))
  const [alphabetText, setAlphabetText] = useState(endsIn01.alphabet.join(', '))
  const [input, setInput] = useState('0101')
  const [run, setRun] = useState<DfaRun | null>(null)
  const [showDiagram, setShowDiagram] = useState(false)

  const problems = useMemo(() => validateDfa(dfa), [dfa])
  const valid = problems.length === 0
  const symbols = [...(run?.input ?? '')]

  const update = (patch: Partial<Dfa>) => {
    setDfa((d) => ({ ...d, ...patch }))
    setRun(null)
  }

  const setTransition = (state: string, symbol: string, to: string) =>
    update({ transitions: { ...dfa.transitions, [state]: { ...dfa.transitions[state], [symbol]: to } } })

  const runAll = () => {
    let r = run ?? initialRun(dfa, input)
    while (r.status === 'running') r = step(dfa, r)
    setRun(r)
  }

  const loadSample = () => {
    setDfa(endsIn01)
    setStatesText(endsIn01.states.join(', '))
    setAlphabetText(endsIn01.alphabet.join(', '))
    setInput('0101')
    setRun(null)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <div className="tool__row">
          <h2 className="tool__grow">Machine</h2>
          <Button variant="secondary" size="sm" onClick={loadSample}>Load sample: ends in 01</Button>
        </div>
        <div className="tool__row tool__row--top">
          <div className="tool__grow">
            <Input
              label="States"
              hint="Comma separated"
              value={statesText}
              onChange={(e) => {
                setStatesText(e.target.value)
                const states = splitList(e.target.value)
                update({ states, accept: dfa.accept.filter((a) => states.includes(a)), start: states.includes(dfa.start) ? dfa.start : (states[0] ?? '') })
              }}
            />
          </div>
          <div className="tool__grow">
            <Input
              label="Alphabet"
              hint="Single characters, comma separated"
              value={alphabetText}
              onChange={(e) => {
                setAlphabetText(e.target.value)
                update({ alphabet: splitList(e.target.value) })
              }}
            />
          </div>
          <Select label="Start state" value={dfa.start} onChange={(e) => update({ start: e.target.value })}>
            {dfa.states.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        <fieldset className="tool__fieldset">
          <legend>Accept states</legend>
          {dfa.states.map((s) => (
            <Checkbox
              key={s}
              label={s}
              checked={dfa.accept.includes(s)}
              onChange={(e) => update({ accept: e.target.checked ? [...dfa.accept, s] : dfa.accept.filter((a) => a !== s) })}
            />
          ))}
        </fieldset>

        <div className="tool__scroll">
          <table className="tool-table">
            <caption className="tool__muted" style={{ textAlign: 'left', paddingBottom: 'var(--space-2)' }}>Transition table (state on symbol goes to)</caption>
            <thead>
              <tr>
                <th scope="col">State</th>
                {dfa.alphabet.map((c) => <th key={c} scope="col" className="tool__mono">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {dfa.states.map((s) => (
                <tr key={s} data-current={run?.state === s}>
                  <th scope="row" className="tool__mono">{s}</th>
                  {dfa.alphabet.map((c) => (
                    <td key={c}>
                      <select
                        className="ui-control ui-control--select"
                        aria-label={`${s} on ${c}`}
                        value={dfa.transitions[s]?.[c] ?? ''}
                        onChange={(e) => setTransition(s, c, e.target.value)}
                      >
                        <option value="">-</option>
                        {dfa.states.map((t) => <option key={t}>{t}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {valid ? (
          <p className="tool__muted" role="status">The machine is complete and deterministic.</p>
        ) : (
          <ul className="tool__problems" role="alert" aria-label="Problems">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </Card>

      <Card className="tool__section">
        <h2>Run</h2>
        <div className="tool__row">
          <div className="tool__grow">
            <Input label="Input string" value={input} onChange={(e) => { setInput(e.target.value); setRun(null) }} spellCheck={false} />
          </div>
          <Button disabled={!valid} onClick={() => setRun(step(dfa, run ?? initialRun(dfa, input)))}>Step</Button>
          <Button variant="secondary" disabled={!valid} onClick={runAll}>Run</Button>
          <Button variant="ghost" onClick={() => setRun(null)}>Reset</Button>
        </div>

        <div className="dfa-states" aria-label="States">
          {dfa.states.map((s) => (
            <span
              key={s}
              className="dfa-state"
              data-current={(run?.state ?? dfa.start) === s}
              data-accept={dfa.accept.includes(s)}
            >
              {s}{dfa.accept.includes(s) ? ' (accept)' : ''}{(run?.state ?? dfa.start) === s ? ' (current)' : ''}
            </span>
          ))}
        </div>

        <p className="dfa-tape" aria-label="Input tape">
          {run ? (
            <>
              <span className="dfa-tape__done" aria-label="consumed">{symbols.slice(0, run.index).join('')}</span>
              <span className="dfa-tape__next" aria-label="remaining">{symbols.slice(run.index).join('')}</span>
            </>
          ) : (
            input || <span className="tool__muted">(empty string)</span>
          )}
        </p>

        <p role="status" className="dfa-result">
          {run?.status === 'accept' && 'Accept'}
          {run?.status === 'reject' && `Reject${run.message ? `: ${run.message}` : ''}`}
          {run?.status === 'running' && `In ${run.state}, ${symbols.length - run.index} symbol(s) left.`}
        </p>
      </Card>

      <Card className="tool__section">
        <div className="tool__row">
          <h2 className="tool__grow">Diagram</h2>
          <Button variant="secondary" size="sm" aria-expanded={showDiagram} onClick={() => setShowDiagram((v) => !v)}>
            {showDiagram ? 'Hide diagram' : 'Show diagram'}
          </Button>
        </div>
        {showDiagram && (valid ? <Diagram source={toMermaid(dfa)} /> : <p className="tool__muted">Fix the machine to draw it.</p>)}
      </Card>
    </div>
  )
}
