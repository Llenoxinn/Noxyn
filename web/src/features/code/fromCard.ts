/** A stored code or trace card (a ```review block in a note) as the question the view takes. */
import type { ReviewCard } from '../../api/types'
import type { AsmTest, JsTest, Question, SqlTest } from './types'

interface Payload {
  lang?: unknown
  src?: unknown
  fix?: unknown
  fn?: unknown
  out?: unknown
  answer?: unknown
  setup?: unknown
  ordered?: unknown
  tests?: unknown
}

const text = (value: unknown) => (typeof value === 'string' ? value : undefined)

/** Null for a plain card, and for a payload this view cannot use (a hand-edited backup): that one shows as a card. */
export function toQuestion(card: ReviewCard): Question | null {
  if (card.kind !== 'code' && card.kind !== 'trace') return null
  let p: Payload
  try {
    p = JSON.parse(card.payload ?? '') as Payload
  } catch {
    return null
  }
  const { lang } = p ?? {}
  const src = text(p?.src)
  if (src === undefined || (lang !== 'js' && lang !== 'asm' && lang !== 'sql')) return null
  const base = { courseCode: card.courseCode, topic: card.noteTitle, noteId: card.noteId, box: card.box }

  if (card.kind === 'trace') {
    const [question, ...more] = card.question.split('\n')
    const out = text(p.out)
    const answer = text(p.answer)
    if (answer === undefined) return null
    return { ...base, kind: 'trace', question, prompt: more.join('\n') || undefined, lang, file: `trace.${lang}`, src, out, answer, setup: text(p.setup), why: card.answer }
  }

  const fix = text(p.fix)
  if (fix === undefined || !Array.isArray(p.tests) || !p.tests.length) return null
  const code = { ...base, kind: 'code' as const, question: card.question, prompt: card.answer, src, fix }
  if (lang === 'js') {
    const fn = text(p.fn)
    // The name is written into the worker's script.
    return fn && /^[A-Za-z_$][\w$]*$/.test(fn) ? { ...code, lang, fn, tests: p.tests as JsTest[] } : null
  }
  if (lang === 'asm') {
    const out = text(p.out)
    return out ? { ...code, lang, out, tests: p.tests as AsmTest[] } : null
  }
  const setup = text(p.setup)
  if (setup === undefined) return null
  return { ...code, lang, ordered: p.ordered === true, tests: (p.tests as SqlTest[]).map((t) => ({ ...t, setup })) }
}
