/** One trace or code question (the prototype's .bench). The question comes in as a prop. */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { courseToken } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { CourseMark } from '../../nx/Mark'
import { Grade } from '../review/Grade'
import { useReviewKeys } from '../review/useReviewKeys'
import { CodeEditor } from './CodeEditor'
import { judge, readTables } from './judge'
import { Stepper } from './Stepper'
import { TestsPanel } from './TestsPanel'
import type { CodeQuestionData, Question, TraceQuestionData, Verdict } from './types'
import { x86 } from './x86'

type OnGrade = (good: boolean) => void

/** Give it a `key` per question: its answer and results live inside. */
export function CodeQuestion({ question, onGrade }: { question: Question; onGrade: OnGrade }) {
  return question.kind === 'trace' ? <Trace q={question} onGrade={onGrade} /> : <Code q={question} onGrade={onGrade} />
}

function From({ q }: { q: Question }) {
  return (
    <p className="path">
      {courseToken(q.courseCode) && <CourseMark code={q.courseCode} size={21} />} {`${q.courseCode}, `}
      <Link to={q.noteId ? `/notes/${q.noteId}` : '/notes'}>{q.topic}</Link>
    </p>
  )
}

function Trace({ q, onGrade }: { q: TraceQuestionData; onGrade: OnGrade }) {
  const [typed, setTyped] = useState('')
  const [answered, setAnswered] = useState<{ ok: boolean; want: string } | null>(null)
  const [step, setStep] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useReviewKeys({ onGrade: answered ? onGrade : undefined })

  const [built, setBuilt] = useState<TraceQuestionData['tables']>()
  useEffect(() => {
    let live = true
    if (q.setup) void readTables(q.setup).then((t) => live && setBuilt(t))
    return () => {
      live = false
    }
  }, [q.setup])
  const tables = q.tables ?? (built?.length ? built : undefined)

  const run = q.lang === 'asm' ? x86(q.src) : null
  const steps = run && answered ? run.steps : null

  function check(e: React.FormEvent) {
    e.preventDefault()
    if (answered) return
    const value = typed.trim()
    if (!value) {
      input.current?.focus()
      Sound.play('no')
      return
    }
    const want = q.answer ?? String(run?.regs[q.out ?? 'eax'])
    setTyped(value)
    setAnswered({ ok: value === want, want })
    Sound.play(value === want ? 'done' : 'no')
  }

  let below: ReactNode = <p>Answer first, then step through it line by line.</p>
  if (tables) {
    below = (
      <div className="tabs2">
        {tables.map(([name, heads, rows]) => (
          <table key={name}>
            <caption>{name}</caption>
            <tbody>
              <tr>
                {heads.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((x, j) => (
                    <td key={j}>{x}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    )
  } else if (steps?.length) below = <Stepper steps={steps} at={step} onStep={setStep} out={q.out} />

  return (
    <div className="bench">
      <section>
        <From q={q} />
        <h1>{q.question}</h1>
        {q.prompt && <p className="big">{q.prompt}</p>}
        <form id="ans" className={answered ? (answered.ok ? 'right' : 'wrong') : ''} onSubmit={check}>
          <Field
            ref={input}
            label="Your answer"
            hint={answered ? '' : 'work it out by hand first'}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="type a number"
            prefix={q.out ? `${q.out.toUpperCase()} =` : 'rows ='}
            status={answered ? (answered.ok ? 'ok' : 'bad') : undefined}
            message={answered && !answered.ok ? `It is ${answered.want}, not ${typed}.` : undefined}
            readOnly={!!answered}
          />
          {!answered && (
            <Button variant="pri" type="submit">
              Check
            </Button>
          )}
        </form>
        {answered && (
          <>
            <p className="why">
              {answered.ok && <b>Exactly. </b>}
              {q.why}
            </p>
            <Grade box={q.box} onGrade={onGrade} />
          </>
        )}
      </section>
      <div>
        <CodeEditor lang={q.lang} src={q.src} name={q.file} line={steps?.[step]?.line} />
        <div className="tr">{below}</div>
      </div>
    </div>
  )
}

function Code({ q, onGrade }: { q: CodeQuestionData; onGrade: OnGrade }) {
  const [src, setSrc] = useState(q.src)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [error, setError] = useState<Verdict['error']>()
  const [done, setDone] = useState(false)
  // A new editor when the solution is shown: caret and line go back to the top.
  const [drawn, setDrawn] = useState(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useReviewKeys({ onGrade: done ? onGrade : undefined })

  async function run(text: string) {
    const next = await judge(q, text)
    if (!alive.current) return
    setVerdict(next)
    setError(next.error)
    const all = !!next.cases?.every((x) => x.ok)
    Sound.play(all ? 'gong' : 'no')
    if (all) setDone(true)
  }

  const shown = q.tests.map((t) => ({ show: t.show, want: typeof t.want === 'object' ? JSON.stringify(t.want) : String(t.want) }))

  return (
    <div className="bench code">
      <section>
        <From q={q} />
        <h1>{q.question}</h1>
        <p className="big">{q.prompt}</p>
        <ul className="eg">
          {shown.slice(0, 3).map((t, i) => (
            <li key={i}>
              <code>{t.show}</code>
              <span>gives</span>
              <code>{t.want}</code>
            </li>
          ))}
        </ul>
        <div id="after">{done && <Grade box={q.box} onGrade={onGrade} />}</div>
      </section>
      <div>
        <CodeEditor
          key={drawn}
          lang={q.lang}
          src={src}
          error={error}
          onChange={(text) => {
            setSrc(text)
            setError(undefined)
          }}
          onRun={run}
        />
        <TestsPanel
          tests={shown}
          verdict={verdict}
          onSolve={() => {
            setSrc(q.fix)
            setVerdict(null)
            setError(undefined)
            setDrawn((n) => n + 1)
          }}
        />
      </div>
    </div>
  )
}
