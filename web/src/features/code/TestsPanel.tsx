/** The prototype's testsPanel(): what the last run said about each case. */
import { TickIcon } from '../../nx/icons'
import type { Verdict } from './types'

export function TestsPanel({ tests, verdict, onSolve }: { tests: { show: string; want: string }[]; verdict: Verdict | null; onSolve: () => void }) {
  const n = tests.length
  const passed = verdict?.cases?.filter((x) => x.ok).length
  const tone = verdict?.cases ? (passed === n ? 'all' : 'some') : verdict ? 'halt' : ''
  const said = !verdict ? `${n} tests, nothing run yet` : verdict.error ? `Stopped at line ${verdict.error.line + 1}` : passed === n ? `All ${n} pass` : `${passed} of ${n} pass`
  return (
    <div className={`tests ${tone}`} id="tests" aria-live="polite">
      <header>
        <b>tests/</b>
        <span>{said}</span>
        {verdict && passed !== n && (
          <button type="button" onClick={onSolve}>
            Show one way to do it
          </button>
        )}
      </header>
      <ol>
        {tests.map((t, i) => {
          const x = verdict?.cases?.[i]
          return (
            <li key={i} className={x ? (x.ok ? 'ok' : 'no') : ''}>
              <i>
                {x && (x.ok ? <TickIcon /> : <Cross />)}
                {x && <span className="sr-only">{x.ok ? 'passed' : 'failed'}</span>}
              </i>
              <code>{t.show}</code>
              {x && !x.ok ? (
                <span>
                  wanted <b>{x.want}</b>, got <b>{x.got}</b>
                </span>
              ) : (
                <span>
                  {x ? '' : 'wants '}
                  <b>{t.want}</b>
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const Cross = () => (
  <svg className="lu" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)
