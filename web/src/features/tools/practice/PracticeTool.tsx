import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../../api/client'
import { Button, Card, Input, Spinner, Textarea } from '../../../components/ui'
import { Diagram, StateTable } from '../theory/MachineView'
import { theoryErrors, useTheory } from '../theory/theoryApi'
import type { PracticeExercise, PracticeKind, PracticeResult } from '../theory/theoryApi'
import { depText } from '../normalization/normalization'
import { dfaEdges, toMermaid } from '../regex-lab/regexLab'
import { feedback, randomSeed } from './practice'

function Exercise({ exercise }: { exercise: PracticeExercise }) {
  if (exercise.kind === 'regex' && exercise.states && exercise.alphabet) {
    const { states, alphabet } = exercise
    return (
      <>
        <p>Write a regex for the language this DFA accepts. Any correct regex passes.</p>
        <Diagram
          states={states.length}
          source={toMermaid('M', states.length, (i) => states[i].accepting, (i) => states[i].dead, dfaEdges(alphabet, states))}
        />
        <StateTable
          caption="DFA transition table"
          headings={['State', 'Kind', ...alphabet]}
          rows={states.map((s, i) => [
            `M${i}`,
            [i === 0 && 'start', s.accepting && 'accepting', s.dead && 'dead'].filter(Boolean).join(', '),
            ...s.next.map((to) => `M${to}`),
          ])}
        />
      </>
    )
  }
  return (
    <>
      <p>
        Find every candidate key of R({exercise.attributes?.join(', ')}).
      </p>
      <ul aria-label="Functional dependencies" className="tool__mono">
        {exercise.dependencies?.map((d, i) => <li key={i}>{depText(d)}</li>)}
      </ul>
    </>
  )
}

/** The server's seed is an int. */
const MAX_SEED = 2_147_483_647

function Practice({ kind }: { kind: PracticeKind }) {
  const [seed, setSeed] = useState(randomSeed)
  const [seedText, setSeedText] = useState(String(seed))
  const [seedError, setSeedError] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const exercise = useTheory<PracticeExercise>('practice/new', { kind, seed })
  const check = useMutation({
    mutationFn: () => api<PracticeResult>('/theory/practice/check', { method: 'POST', body: { kind, seed, answer } }),
  })
  const loadErrors = theoryErrors(exercise.error)
  const checkErrors = theoryErrors(check.error)

  const open = (next: number) => {
    setSeed(next)
    setSeedText(String(next))
    setSeedError(null)
    setAnswer('')
    check.reset()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    check.mutate()
  }

  const goToSeed = (e: React.FormEvent) => {
    e.preventDefault()
    const text = seedText.trim()
    const n = Number(text)
    if (/^\d+$/.test(text) && n >= 1 && n <= MAX_SEED) open(n)
    else setSeedError(`Use a whole number from 1 to ${MAX_SEED}.`)
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>Exercise</h2>
        <form className="tool__row" onSubmit={goToSeed}>
          <Input
            label="Seed"
            hint="The same seed always gives the same exercise."
            value={seedText}
            inputMode="numeric"
            error={seedError ?? undefined}
            onChange={(e) => setSeedText(e.target.value)}
            className="tool__mono"
          />
          <Button type="submit">Open</Button>
          <Button onClick={() => open(randomSeed())}>New exercise</Button>
        </form>
        {loadErrors.general && <p role="alert" className="tool__problems">{loadErrors.general}</p>}
        {!exercise.data && !exercise.error && <Spinner label="Loading exercise" />}
        {exercise.data && <Exercise exercise={exercise.data} />}
      </Card>

      {exercise.data && (
        <Card className="tool__section">
          <h2>Your answer</h2>
          <form className="tool__section" onSubmit={submit}>
            {kind === 'regex' ? (
              <Input
                label="Regex"
                hint="Use | for or, * for zero or more, + for one or more, ? for optional, ( ), ε and ∅."
                error={checkErrors.fields.answer}
                value={answer}
                maxLength={200}
                onChange={(e) => setAnswer(e.target.value)}
                spellCheck={false}
                autoCapitalize="off"
                className="tool__mono"
              />
            ) : (
              <Textarea
                label="Candidate keys"
                hint="One key per line (or separated by ;), attributes by commas or spaces, like A, D."
                error={checkErrors.fields.answer}
                value={answer}
                rows={3}
                onChange={(e) => setAnswer(e.target.value)}
                spellCheck={false}
                autoCapitalize="off"
                className="tool__mono"
              />
            )}
            <div className="tool__row">
              <Button type="submit" variant="primary" loading={check.isPending}>Check</Button>
            </div>
          </form>
          {checkErrors.general && <p role="alert" className="tool__problems">{checkErrors.general}</p>}
          <div role="status" className="theory-break">
            {check.data && feedback(check.data, exercise.data?.alphabet ?? undefined).map((line) => <p key={line}>{line}</p>)}
          </div>
        </Card>
      )}
    </div>
  )
}

export function RegexPracticeTool() {
  return <Practice kind="regex" />
}

export function KeysPracticeTool() {
  return <Practice kind="keys" />
}
