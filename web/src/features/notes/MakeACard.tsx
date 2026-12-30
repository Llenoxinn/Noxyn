import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useUpdateNote } from '../../api/hooks'
import type { Note } from '../../api/types'
import { useToast } from '../../components/ui'
import { courseToken } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'

/** Quick index-card form that appends a `Q:` / `A:` flashcard to the active note body. */
export function MakeACard({ note, disabled = false }: { note: Note; disabled?: boolean }) {
  const { toast } = useToast()
  const update = useUpdateNote()
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')

  const token = courseToken(note.courseCode)
  const cardStyle = token ? ({ ['--c' as string]: `var(--${token})` } as CSSProperties) : undefined

  function submit() {
    if (disabled) return
    const q = question.trim()
    const a = answer.trim()
    if (!q || !a) {
      Sound.play('no')
      toast({ message: 'A card needs both sides.' })
      return
    }
    if (update.isPending) return
    const nextCard = `Q: ${q}\nA: ${a}`
    const body = note.body ? `${note.body}\n\n${nextCard}` : nextCard
    update.mutate(
      { id: note.id, input: { courseCode: note.courseCode, title: note.title, body, tags: note.tags } },
      {
        onSuccess: () => {
          setQuestion('')
          setAnswer('')
          Sound.play('flip')
          toast({ message: 'In box 1. Back tomorrow.' })
        },
        onError: () => {
          Sound.play('no')
          toast({ message: 'That did not save', tone: 'danger' })
        },
      },
    )
  }

  return (
    <div className="maker">
      <SecHead name="make-a-card/" note="Tab turns it over" />
      <div className="icard" style={cardStyle}>
        <div className="side">
          <small>front</small>
          <textarea
            id="mq"
            rows={2}
            aria-label="Question"
            placeholder="What would you forget first?"
            value={question}
            disabled={disabled}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <CourseMark code={note.courseCode} size={21} />
        </div>
        <div className="side bk2">
          <small>back</small>
          <textarea
            id="ma"
            rows={2}
            aria-label="Answer"
            placeholder="Say it in one line."
            value={answer}
            disabled={disabled}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </div>
      </div>
      <div className="slot">
        <span>box 1</span>
        <i />
        <button type="button" className="btn ink sm" onClick={submit} disabled={disabled || update.isPending}>
          Drop it in
        </button>
      </div>
      <p className="mut">
        {disabled
          ? 'Finish editing the note first, or write Q: and A: lines directly in the editor.'
          : 'Or write Q: and A: lines in any note. Same card, no form.'}
      </p>
    </div>
  )
}
