// Pure helpers for the CMSC 127 SQL playground (no sql.js import here, so this file stays light).

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
CREATE TABLE students (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  program TEXT NOT NULL,
  year_level INTEGER NOT NULL
);
CREATE TABLE courses (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  units INTEGER NOT NULL
);
CREATE TABLE enrollments (
  student_id INTEGER NOT NULL REFERENCES students(id),
  course_code TEXT NOT NULL REFERENCES courses(code),
  grade REAL,
  PRIMARY KEY (student_id, course_code)
);
INSERT INTO students VALUES
  (1, 'Ana Reyes', 'BS CS', 2),
  (2, 'Ben Santos', 'BS CS', 2),
  (3, 'Carla Lim', 'BS CS', 3),
  (4, 'Dan Cruz', 'BS IT', 2),
  (5, 'Ella Tan', 'BS CS', 1);
INSERT INTO courses VALUES
  ('CMSC 106', 'Research Methods for Computer Science', 3),
  ('CMSC 127', 'File Processing and Database Systems', 3),
  ('CMSC 133', 'Computer Organization and Architecture', 3),
  ('CMSC 141', 'Introduction to the Theory of Computation', 3),
  ('PE 2', 'Physical Education 2', 2);
INSERT INTO enrollments VALUES
  (1, 'CMSC 127', 1.25),
  (1, 'CMSC 141', 1.5),
  (2, 'CMSC 127', 2.0),
  (2, 'CMSC 133', 1.75),
  (3, 'CMSC 106', 1.0),
  (3, 'CMSC 127', 1.5),
  (4, 'CMSC 127', 2.5),
  (4, 'PE 2', 1.0),
  (5, 'CMSC 141', NULL),
  (5, 'PE 2', 1.25);
`

export const DEFAULT_QUERY = `SELECT s.name, c.code, e.grade
FROM enrollments e
JOIN students s ON s.id = e.student_id
JOIN courses c ON c.code = e.course_code
WHERE c.code = 'CMSC 127'
ORDER BY e.grade;`

export type SqlValue = number | string | Uint8Array | null

export interface ResultTable {
  columns: string[]
  rows: SqlValue[][]
}

/** The slice of the sql.js Database that we use, so tests can fake it. */
export interface SqlDatabase {
  exec(sql: string): { columns: string[]; values: SqlValue[][] }[]
  getRowsModified(): number
  close(): void
}

export type RunOutcome =
  | { ok: true; tables: ResultTable[]; message: string }
  | { ok: false; error: string }

export function runSql(db: SqlDatabase, sql: string): RunOutcome {
  if (!sql.trim()) return { ok: false, error: 'Type a query first.' }
  try {
    const results = db.exec(sql)
    const tables = results.map((r) => ({ columns: r.columns, rows: r.values }))
    const changed = db.getRowsModified()
    const message =
      tables.length > 0
        ? `${tables.map((t) => `${t.rows.length} row${t.rows.length === 1 ? '' : 's'}`).join(', ')}`
        : `Statement ran. ${changed} row${changed === 1 ? '' : 's'} changed.`
    return { ok: true, tables, message }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export function displayValue(v: SqlValue): string {
  if (v === null) return 'NULL'
  if (v instanceof Uint8Array) return `<${v.length} bytes>`
  return String(v)
}
