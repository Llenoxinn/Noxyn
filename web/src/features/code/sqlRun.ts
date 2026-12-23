/** A SQL answer against a question's test cases, each on a fresh in-memory database. No sql.js import: the caller passes it in. */
import type { SqlJsStatic } from 'sql.js'
import type { SqlTest, TraceQuestionData, Verdict } from './types'

/** The line that holds the word SQLite complains about, when it names one. */
function lineOf(src: string, message: string) {
  const word = /near "([^"]+)"|no such (?:column|table): (\S+)/.exec(message)
  const found = word?.[1] ?? word?.[2]
  if (!found) return 0
  const whole = new RegExp(`(^|\\W)${found.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\W)`, 'i')
  return Math.max(0, src.split('\n').findIndex((l) => whole.test(l)))
}

/** The tables a setup script makes, to show under a trace question. At most 50 rows each. */
export function tablesOf(SQL: SqlJsStatic, setup: string): NonNullable<TraceQuestionData['tables']> {
  const db = new SQL.Database()
  try {
    db.run(setup)
    const names = db.exec("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid")[0]?.values ?? []
    return names.map(([name]) => {
      const query = db.prepare(`SELECT * FROM "${String(name).replaceAll('"', '""')}" LIMIT 50`)
      const heads = query.getColumnNames()
      const rows: string[][] = []
      while (query.step()) rows.push(query.get().map((x) => (x === null ? 'NULL' : String(x))))
      query.free()
      return [String(name), heads, rows]
    })
  } catch {
    return []
  } finally {
    db.close()
  }
}

export function runSqlCases(SQL: SqlJsStatic, src: string, tests: SqlTest[], ordered = false): Verdict {
  if (!src.trim()) return { error: { line: 0, msg: 'Type a query first.' } }
  const cases = []
  for (const test of tests) {
    const db = new SQL.Database()
    try {
      db.run(test.setup)
      const rows: unknown[][] = db.exec(src).at(-1)?.values ?? []
      const same = (list: unknown[][]) => {
        const each = list.map((row) => JSON.stringify(row))
        return (ordered ? each : each.sort()).join()
      }
      cases.push({ in: test.show, want: JSON.stringify(test.want), got: JSON.stringify(rows.slice(0, 50)), ok: same(rows) === same(test.want) })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { error: { line: lineOf(src, msg), msg } }
    } finally {
      db.close()
    }
  }
  return { cases }
}
