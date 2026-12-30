/** The shape of a code or trace question, as the view takes it (see fromCard.ts). */
export type Lang = 'js' | 'asm' | 'sql'

export interface Judged {
  in: string
  want: string
  got: string
  ok: boolean
}

export interface CodeError {
  /** 0 based. */
  line: number
  msg: string
}

export type Verdict = { error: CodeError; cases?: undefined } | { cases: Judged[]; error?: undefined }

export interface JsTest {
  show: string
  /** The arguments the function gets. */
  in: unknown[]
  want: unknown
}

export interface AsmTest {
  show: string
  /** Registers set before the program starts. */
  regs: Record<string, number>
  want: number
}

export interface SqlTest {
  show: string
  /** Builds the tables in a fresh database. */
  setup: string
  /** The rows the query must give. */
  want: unknown[][]
}

interface Base {
  courseCode: string
  topic: string
  noteId?: number
  question: string
  /** Leitner box 1 to 5. */
  box: number
}

export type CodeQuestionData = Base & { kind: 'code'; prompt: string } & (
    | { lang: 'js'; fn: string; src: string; fix: string; tests: JsTest[] }
    | { lang: 'asm'; out: string; src: string; fix: string; tests: AsmTest[] }
    | { lang: 'sql'; ordered?: boolean; src: string; fix: string; tests: SqlTest[] }
  )

export type TraceQuestionData = Base & {
  kind: 'trace'
  lang: Lang
  file: string
  src: string
  why: string
  /** More text under the question, where the block has it. */
  prompt?: string
  /** SQL that builds the tables shown under the code. */
  setup?: string
  /** The register the answer is read from (x86). */
  out?: string
  /** The answer, where it is not read from a register. */
  answer?: string
  /** Tables shown under the code: name, headings, rows. */
  tables?: [string, string[], (string | number)[][]][]
}

export type Question = CodeQuestionData | TraceQuestionData
