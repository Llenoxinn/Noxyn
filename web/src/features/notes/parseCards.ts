export interface Card {
  question: string
  answer: string
}

/**
 * Flashcards from plain text: a line starting `Q:` then a line starting `A:`.
 * A question runs until `A:`; an answer runs until a blank line or the next `Q:`.
 * A `Q:` without an `A:` is dropped. Fenced code blocks are skipped.
 */
export function parseCards(markdown: string): Card[] {
  const cards: Card[] = []
  let question: string[] | null = null
  let answer: string[] | null = null
  let fenced = false

  const finish = () => {
    if (question && answer) cards.push({ question: question.join('\n').trim(), answer: answer.join('\n').trim() })
    question = null
    answer = null
  }

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      finish()
      continue
    }
    if (fenced) continue
    if (/^Q:/.test(line)) {
      finish()
      question = [line.slice(2).trim()]
    } else if (/^A:/.test(line) && question && !answer) {
      answer = [line.slice(2).trim()]
    } else if (line.trim() === '') {
      finish()
    } else if (answer) {
      answer.push(line.trim())
    } else if (question) {
      question.push(line.trim())
    }
  }
  finish()
  return cards.filter((c) => c.question && c.answer)
}
