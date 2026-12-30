import type { Ref } from 'react'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'

interface Props {
  course: { code: string; token: string }
  question: string
  answer: string
  onQuestion: (value: string) => void
  onAnswer: (value: string) => void
  onKeep: () => void
  busy: boolean
  questionRef: Ref<HTMLTextAreaElement>
  cardRef: Ref<HTMLDivElement>
}

/** The prototype's maker(): a card you write on. */
export function Maker({ course, question, answer, onQuestion, onAnswer, onKeep, busy, questionRef, cardRef }: Props) {
  return (
    <div className="maker">
      <SecHead name="make-a-card/" note="Tab turns it over" />
      <div className="icard" ref={cardRef} style={{ ['--c' as string]: `var(--${course.token})` }}>
        <div className="side">
          <small>front</small>
          <textarea ref={questionRef} rows={2} aria-label="Question" placeholder="What would you forget first?" value={question} onChange={(e) => onQuestion(e.target.value)} />
          <CourseMark code={course.code} size={21} />
        </div>
        <div className="side bk2">
          <small>back</small>
          <textarea rows={2} aria-label="Answer" placeholder="Say it in one line." value={answer} onChange={(e) => onAnswer(e.target.value)} />
        </div>
      </div>
      <div className="slot">
        <span>box 1</span>
        <i />
        <button type="button" className="btn ink sm" onClick={onKeep} disabled={busy}>
          Drop it in
        </button>
      </div>
      <p className="mut">Or write Q: and A: lines in any note. Same card, no form.</p>
    </div>
  )
}
