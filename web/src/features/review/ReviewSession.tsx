import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { useNotes, useReviewCard } from '../../api/hooks'
import type { ReviewCard, ReviewStats } from '../../api/types'
import { useToast } from '../../components/ui'
import { courseToken } from '../../design/themes'
import { calm } from '../../lib/calm'
import { formatManila } from '../../lib/dates'
import { Sound } from '../../lib/sound'
import { Button } from '../../nx/Button'
import { Chip } from '../../nx/Chip'
import { Loading } from '../../nx/icons'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import { State } from '../../nx/State'
import { Coming } from '../../nx/viz/Coming'
import { CodeQuestion } from '../code/CodeQuestion'
import { toQuestion } from '../code/fromCard'
import { Boxes } from './Boxes'
import { Grade } from './Grade'
import { useReviewKeys } from './useReviewKeys'
import './review.css'

interface Props {
  cards: ReviewCard[]
  /** From /review/stats over every course: how many are due in each. */
  stats?: ReviewStats
  /** From /review/stats for the chosen course: the boxes, the next 14 days and the next due date. */
  counts?: ReviewStats
  course: string
  onCourse: (code: string) => void
}

/** The prototype redraws the page inside a view transition when a card is answered or a tab is picked. */
function redraw(change: () => void) {
  if (!document.startViewTransition || calm()) return change()
  document.startViewTransition(() => flushSync(change))?.ready?.catch(() => {})
}

type Kind = '' | 'card' | 'trace' | 'code'

/** "Write one" opens the note touched last, ready for a ```review block, or Notes when there is none. */
function WriteOne() {
  const navigate = useNavigate()
  const notes = useNotes()
  const last = Array.isArray(notes.data) ? notes.data[0] : undefined
  return <State kind="nocode" on={[() => navigate(last ? `/notes/${last.id}` : '/notes')]} />
}

/**
 * One pass over a snapshot of the due cards: question, turn it over, Again / Got it.
 * Keys: Space turns the card, 1 = Again, 2 = Got it. Cards marked Again can be run again at the end.
 * Code and trace questions sit in the same deck and bring their own view and keys.
 */
export function ReviewSession({ cards, stats, counts, course, onCourse }: Props) {
  const grade = useReviewCard()
  const { toast } = useToast()
  const navigate = useNavigate()
  // "Today" is fixed when the page opens, so the dates do not move under the reader.
  const [now] = useState(() => Date.now())
  const [deck, setDeck] = useState(cards)
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set())
  const [shown, setShown] = useState(false)
  // The grade buttons arrive once the card has finished turning.
  const [turned, setTurned] = useState(false)
  const [missed, setMissed] = useState<ReviewCard[]>([])
  const [kind, setKind] = useState<Kind>('')
  const [started, setStarted] = useState(() => Date.now())
  const [ended, setEnded] = useState(started)
  const turnButton = useRef<HTMLButtonElement>(null)
  const face = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'face' | 'turn' | null>(null)
  // Cards whose grade is on its way, so a second press before the next card is drawn sends nothing.
  const sent = useRef(new Set<string>())
  const answerId = useId()

  const questions = useMemo(() => new Map(deck.map((c) => [c.cardKey, toQuestion(c)])), [deck])
  const kindOf = (c: ReviewCard) => questions.get(c.cardKey)?.kind ?? 'card'
  const ofKind = (k: Kind) => (k ? deck.filter((c) => kindOf(c) === k) : deck)
  const chosen = ofKind(kind)
  const left = chosen.filter((c) => !answered.has(c.cardKey))
  const card = left[0] as ReviewCard | undefined
  const question = card ? questions.get(card.cardKey) : null

  function show() {
    if (!card || shown) return
    if (document.activeElement === turnButton.current) focusNext.current = 'face'
    setShown(true)
    Sound.play('flip')
  }

  useEffect(() => {
    if (!shown) return
    const timer = window.setTimeout(() => setTurned(true), calm() ? 0 : 420)
    return () => window.clearTimeout(timer)
  }, [shown])

  // The button the keyboard was on is gone: put it on the one that took its place.
  useEffect(() => {
    if (focusNext.current === 'face' && turned) face.current?.focus({ preventScroll: true })
    else if (focusNext.current === 'turn' && !shown) (turnButton.current ?? document.getElementById('main'))?.focus({ preventScroll: true })
    else return
    focusNext.current = null
  }, [turned, shown, card?.cardKey])

  function answer(good: boolean) {
    if (!card || sent.current.has(card.cardKey)) return
    sent.current.add(card.cardKey)
    let failed = false
    // mutateAsync, because mutate only reports on the latest call. The next card does not wait for either.
    grade.mutateAsync({ cardKey: card.cardKey, result: good ? 'good' : 'again' }).catch((err) => {
      failed = true
      if (err instanceof ApiError && err.status === 404) {
        toast({ message: 'That card is no longer in its note, so it was skipped.' })
        dropCard(card)
        return
      }
      toast({ message: 'Could not save that answer', tone: 'danger' })
      bringBack(card)
    })
    Sound.play(good ? 'done' : 'undo')
    if (document.activeElement && document.activeElement !== document.body) focusNext.current = 'turn'
    redraw(() => {
      // A save can fail before this draws; that card has not been answered.
      if (!failed) {
        if (!good) setMissed((m) => [...m, card])
        setAnswered((a) => new Set(a).add(card.cardKey))
        // The last of one kind: carry on with whatever else is due.
        if (kind && left.length === 1) setKind('')
      }
      setShown(false)
      setTurned(false)
      setEnded(Date.now())
    })
  }

  /** A grade that was not saved: the card goes to the back of the deck, so the one on screen stays. */
  function bringBack(lost: ReviewCard) {
    sent.current.delete(lost.cardKey)
    const others = (list: ReviewCard[]) => list.filter((c) => c.cardKey !== lost.cardKey)
    setDeck((d) => [...others(d), lost])
    setAnswered((a) => new Set([...a].filter((key) => key !== lost.cardKey)))
    setMissed(others)
  }

  /** A card removed from its note mid-session: drop it so the session can still finish. */
  function dropCard(gone: ReviewCard) {
    sent.current.delete(gone.cardKey)
    const others = (list: ReviewCard[]) => list.filter((c) => c.cardKey !== gone.cardKey)
    setDeck(others)
    setAnswered((a) => new Set([...a].filter((key) => key !== gone.cardKey)))
    setMissed(others)
  }

  function runMissed() {
    sent.current.clear()
    redraw(() => {
      setDeck(missed)
      setMissed([])
      setAnswered(new Set())
      setKind('')
      setStarted(Date.now())
    })
    Sound.play('tap')
  }

  useReviewKeys({ onShow: card && !question ? show : undefined, onGrade: card && shown && !question ? answer : undefined })

  function pick(next: Kind) {
    Sound.play('tap')
    redraw(() => {
      setKind(next)
      setShown(false)
      setTurned(false)
    })
  }

  const poster = () => navigate('/poster?kind=review')
  const boxes = counts?.boxes ?? [0, 0, 0, 0, 0]
  const coming = counts?.coming ?? Array<number>(14).fill(0)

  const done = (cardsDone: number) => {
    if (!counts) return <Loading />
    const tomorrow = coming[0]
    const note = boxes.every((n) => n === 0) ? 'Write Q: and A: lines in a note and they become cards.' : tomorrow === 0 && counts.nextDueAt ? `Next review ${formatManila(counts.nextDueAt, 'EEE, MMM d')}.` : undefined
    return (
      <>
        <State
          kind="review"
          cards={cardsDone}
          minutes={cardsDone ? Math.max(1, Math.round((ended - started) / 60_000)) : 0}
          missed={missed.length}
          tomorrow={tomorrow}
          on={[poster]}
        />
        <div className="cols">
          <Boxes
            boxes={boxes}
            hot={-1}
            note={note}
            links={
              <>
                {missed.length > 0 && (
                  <button type="button" className="lnk" onClick={runMissed}>
                    Review {missed.length} missed
                  </button>
                )}
                <button type="button" className="lnk" onClick={poster}>
                  Poster
                </button>
              </>
            }
          />
        </div>
      </>
    )
  }

  if (answered.size === deck.length) return done(deck.length)

  // Only worth showing when there is a course to choose between.
  const courses = stats?.byCourse ?? []
  const codes = courses.map((c) => c.courseCode)
  if (course && !codes.includes(course)) codes.push(course)
  const chips = (
    <div className="chips">
      <Chip pressed={!kind} count={ofKind('').length} onClick={() => pick('')}>
        All
      </Chip>
      <Chip pressed={kind === 'card'} count={ofKind('card').length} onClick={() => pick('card')}>
        Cards
      </Chip>
      <Chip pressed={kind === 'trace'} count={ofKind('trace').length} onClick={() => pick('trace')}>
        Trace
      </Chip>
      <Chip pressed={kind === 'code'} count={ofKind('code').length} onClick={() => pick('code')}>
        Code
      </Chip>
      {(codes.length > 1 || course) &&
        codes.map((code) => (
          <Chip
            key={code}
            className="chip rv-course"
            pressed={course === code}
            course={courseToken(code) ?? 'text'}
            mark={courseToken(code) ? <CourseMark code={code} size={14} color="currentColor" /> : undefined}
            count={courses.find((c) => c.courseCode === code)?.due ?? 0}
            onClick={() => {
              Sound.play('tap')
              onCourse(course === code ? '' : code)
            }}
          >
            {code}
          </Chip>
        ))}
      <span className="grow" />
      <small className="mut">
        {Math.min(chosen.length - left.length + 1, chosen.length)} of {chosen.length}
      </small>
    </div>
  )

  if (!card) {
    return (
      <>
        {chips}
        {/* None at all, or only none due of this kind. */}
        {(kind === 'trace' || kind === 'code') && !chosen.length && !counts?.questions ? <WriteOne /> : done(0)}
      </>
    )
  }

  if (question) {
    return (
      <>
        {chips}
        <CodeQuestion key={`${card.cardKey}:${started}`} question={question} onGrade={answer} />
      </>
    )
  }

  const token = courseToken(card.courseCode) ?? 'text'
  const hot = Math.min(shown ? card.box : card.box - 1, 4)
  const total = coming.reduce((a, b) => a + b, 0)
  const most = Math.max(...coming)

  return (
    <>
      {chips}
      <div className="rev">
        <section className="ask">
          <p className="path">
            {courseToken(card.courseCode) && <CourseMark code={card.courseCode} size={21} />} {`${card.courseCode}, `}
            <Link to={`/notes/${card.noteId}`}>{card.noteTitle}</Link>
          </p>
          <h1>{card.question}</h1>
          {turned ? (
            <Grade box={card.box} onGrade={answer} />
          ) : (
            <div className="acts">
              <Button ref={turnButton} variant="pri" onClick={show}>
                Turn it over <kbd>Space</kbd>
              </Button>
              <span className="mut">Say it out loud first.</span>
            </div>
          )}
        </section>
        {/* A new element for each card, so the last answer is not seen turning back. */}
        <button
          key={card.cardKey}
          ref={face}
          type="button"
          className={shown ? 'card3 on' : 'card3'}
          aria-label={shown ? 'Answer' : 'Turn the card over'}
          aria-describedby={shown ? answerId : undefined}
          onClick={show}
        >
          <span className="f" style={{ ['--c' as string]: `var(--${token})`, ['--onc' as string]: token === 'text' ? 'var(--bg)' : `var(--on-${token})` }}>
            <i>{courseToken(card.courseCode) && <CourseMark code={card.courseCode} size={119} color="currentColor" />}</i>
          </span>
          <span className="b">
            <small>answer/</small>
            <b id={answerId}>{shown ? card.answer : ''}</b>
          </span>
        </button>
      </div>
      {counts && (
        <div className="cols three">
          <Boxes
            boxes={boxes}
            hot={hot}
            links={
              <button type="button" className="lnk" onClick={poster}>
                Poster
              </button>
            }
          />
          <section>
            <SecHead name="coming-up/" note={`${total} in 14 days`} />
            <Coming counts={coming} />
            <div className="ends">
              <small>tomorrow, {coming[0]}</small>
              {most > 0 && (
                <small>
                  {formatManila(new Date(now + (coming.indexOf(most) + 1) * 86_400_000).toISOString(), 'd MMM')}, {most}
                </small>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
