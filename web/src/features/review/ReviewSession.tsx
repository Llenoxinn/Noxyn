import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useReviewCard } from '../../api/hooks'
import type { ReviewCard } from '../../api/types'
import { Button, CourseDot, useToast } from '../../components/ui'
import { formatManila } from '../../lib/dates'
import './review.css'

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

interface Props {
  cards: ReviewCard[]
  /** Earliest due date of the cards that are not due yet (from /review/stats). */
  nextDueAt: string | null
}

/**
 * One pass over a snapshot of the due cards: question, reveal, Again / Got it.
 * Keys: Space reveals, 1 = Again, 2 = Got it. Cards marked Again can be run again at the end.
 */
export function ReviewSession({ cards, nextDueAt }: Props) {
  const grade = useReviewCard()
  const { toast } = useToast()
  const [deck, setDeck] = useState(cards)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [missed, setMissed] = useState<ReviewCard[]>([])
  const [gotIt, setGotIt] = useState(0)
  const [total, setTotal] = useState(cards.length)

  const card = deck[index] as ReviewCard | undefined

  function answer(good: boolean) {
    if (!card) return
    grade.mutate(
      { cardKey: card.cardKey, result: good ? 'good' : 'again' },
      { onError: () => toast({ message: 'Could not save that answer', tone: 'danger' }) },
    )
    if (good) setGotIt((n) => n + 1)
    else setMissed((m) => [...m, card])
    setIndex((i) => i + 1)
    setRevealed(false)
  }

  function runMissed() {
    setDeck(missed)
    setMissed([])
    setIndex(0)
    setGotIt(0)
    setTotal(missed.length)
    setRevealed(false)
  }

  const latest = useRef({ revealed, card, answer })
  useEffect(() => {
    latest.current = { revealed, card, answer }
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isTypingTarget(event.target) || document.querySelector('[role="dialog"]')) return
      const { revealed: shown, card: current, answer: reply } = latest.current
      if (!current) return
      if (event.key === ' ' && !shown) {
        event.preventDefault()
        setRevealed(true)
      } else if (shown && (event.key === '1' || event.key === '2')) {
        event.preventDefault()
        reply(event.key === '2')
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!card) {
    return (
      <section className="review-done" aria-label="Session summary">
        <p className="review-done__score">
          {gotIt} of {total}
        </p>
        <p className="review-done__sub">cards marked Got it</p>
        <p className="review-done__next">
          {missed.length > 0 && `${missed.length} marked Again will come back today. `}
          {nextDueAt ? `Next review ${formatManila(nextDueAt, 'EEE, MMM d')}.` : missed.length === 0 && 'Nothing else is scheduled yet.'}
        </p>
        <div className="review-done__actions">
          {missed.length > 0 && (
            <Button variant="secondary" onClick={runMissed}>
              Review {missed.length} missed
            </Button>
          )}
          <Link to="/" className="ui-btn ui-btn--primary ui-btn--md">
            Back to Today
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="review-card" aria-label="Flashcard">
      <div
        className="review-progress"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={deck.length}
        aria-valuenow={index}
      >
        <span style={{ width: `${(index / deck.length) * 100}%` }} />
      </div>
      <p className="review-card__meta">
        <CourseDot code={card.courseCode} />
        <span>{card.courseCode}</span>
        <span aria-hidden="true">·</span>
        <Link to={`/notes/${card.noteId}`}>{card.noteTitle}</Link>
        <span className="review-card__count">
          {index + 1} / {deck.length} · Box {card.box}
        </span>
      </p>
      <p className="review-card__q">{card.question}</p>
      {revealed ? (
        <>
          <p className="review-card__a">{card.answer}</p>
          <div className="review-actions">
            <Button variant="secondary" size="lg" onClick={() => answer(false)}>
              Again <kbd>1</kbd>
            </Button>
            <Button size="lg" onClick={() => answer(true)}>
              Got it <kbd>2</kbd>
            </Button>
          </div>
        </>
      ) : (
        <div className="review-actions">
          <Button size="lg" onClick={() => setRevealed(true)}>
            Show answer <kbd>Space</kbd>
          </Button>
        </div>
      )}
    </section>
  )
}
