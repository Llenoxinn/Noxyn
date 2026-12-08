import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Button, Card, Spinner, Textarea } from '../../../components/ui'
import '../tools.css'
import { DEFAULT_QUERY, displayValue, runSql } from './sql'
import type { RunOutcome, SqlDatabase } from './sql'
import { openSampleDatabase } from './sqlEngine'

export default function SqlTool() {
  const dbRef = useRef<SqlDatabase | null>(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState(DEFAULT_QUERY)
  const [outcome, setOutcome] = useState<RunOutcome | null>(null)

  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const db = await openSampleDatabase()
        if (cancelled) {
          db.close()
          return
        }
        dbRef.current?.close()
        dbRef.current = db
        setReady(true)
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Could not load the SQL engine.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(
    () => () => {
      dbRef.current?.close()
      dbRef.current = null
    },
    [],
  )

  const run = () => {
    if (dbRef.current) setOutcome(runSql(dbRef.current, query))
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      run()
    }
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <h2>Sample database</h2>
        <p className="tool__muted">
          Tables: <code>students(id, name, program, year_level)</code>, <code>courses(code, title, units)</code>,{' '}
          <code>enrollments(student_id, course_code, grade)</code>. It runs in your browser and is rebuilt on every reset.
        </p>
        <Textarea
          label="SQL"
          className="sql-editor"
          rows={8}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          hint="Ctrl+Enter runs the query."
        />
        <div className="tool__row">
          <Button onClick={run} disabled={!ready}>Run</Button>
          <Button variant="secondary" onClick={() => { setOutcome(null); setReady(false); setLoadError(null); setReloadKey((k) => k + 1) }}>Reset database</Button>
          {!ready && !loadError && <Spinner size={16} label="Loading SQL engine" />}
        </div>
        {loadError && <p role="alert" className="sql-error">{loadError}</p>}
      </Card>

      {outcome && (
        <Card className="tool__section" aria-live="polite">
          <h2>Result</h2>
          {outcome.ok ? (
            <>
              <p className="tool__muted">{outcome.message}</p>
              {outcome.tables.map((t, i) => (
                <div className="tool__scroll" key={i}>
                  <table className="tool-table">
                    <thead>
                      <tr>{t.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {t.rows.map((row, r) => (
                        <tr key={r}>{row.map((v, c) => <td key={c} className="tool-table__cell">{displayValue(v)}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </>
          ) : (
            <p role="alert" className="sql-error">{outcome.error}</p>
          )}
        </Card>
      )}
    </div>
  )
}
