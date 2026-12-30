/** Runs an answer against its question's test cases, in whichever language it is. */
import { runJs, TIMEOUT_MS } from './runJs'
import type { SqlJob } from './sql.worker'
import type { CodeQuestionData, TraceQuestionData, Verdict } from './types'
import { x86 } from './x86'

const NO_SQLITE = 'SQLite could not be loaded, so nothing was run.'

/** One job for a fresh SQL worker; `stopped` is the answer when it never comes back. */
function ask<T>(job: SqlJob, stopped: (msg: string) => T): Promise<T> {
  return new Promise((done) => {
    const worker = new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' })
    let timer: number | undefined
    const end = (result: T) => {
      clearTimeout(timer)
      worker.terminate()
      done(result)
    }
    worker.onmessage = (e: MessageEvent<'ready' | 'failed' | T>) => {
      if (e.data === 'failed') return end(stopped(NO_SQLITE))
      if (e.data !== 'ready') return end(e.data as T)
      // The clock starts once SQLite is loaded, so a slow first load is not called a loop.
      timer = window.setTimeout(() => end(stopped('Still running after 1.5 seconds, so Noxyn stopped it. Look for a loop that never ends.')), TIMEOUT_MS)
      worker.postMessage(job)
    }
    // A worker whose script did not arrive reports an error with no message.
    worker.onerror = (e) => end(stopped(e.message || NO_SQLITE))
  })
}

/** A trace question's tables, built off the page like any other SQL. */
export const readTables = (setup: string) => ask<NonNullable<TraceQuestionData['tables']>>({ setup }, () => [])

export async function judge(q: CodeQuestionData, src: string): Promise<Verdict> {
  if (q.lang === 'sql') return ask<Verdict>({ src, tests: q.tests, ordered: q.ordered }, (msg) => ({ error: { line: 0, msg } }))
  if (q.lang === 'asm') {
    const cases = []
    for (const t of q.tests) {
      const run = x86(src, t.regs)
      if (run.error) return { error: run.error }
      cases.push({ in: t.show, want: String(t.want), got: String(run.regs[q.out]), ok: run.regs[q.out] === t.want })
    }
    return { cases }
  }
  const run = await runJs(src, q.fn, q.tests.map((t) => t.in))
  if (run.error) return { error: run.error }
  // The answer runs beside the code that reports on it and can change what that sends.
  const rows: unknown = run.res
  if (!Array.isArray(rows) || rows.length !== q.tests.length || !rows.every((r) => typeof r?.got === 'string' || typeof r?.err === 'string')) {
    return { error: { line: 0, msg: 'The answer did not give one result for each test.' } }
  }
  const thrown = run.res.find((x) => x.err !== undefined)
  if (thrown?.err !== undefined) return { error: { line: thrown.line, msg: thrown.err } }
  return {
    cases: q.tests.map((t, i) => {
      const got = (run.res[i] as { got: string }).got
      const want = JSON.stringify(t.want)
      return { in: t.show, want, got, ok: got === want }
    }),
  }
}
