import { useMemo, useState } from 'react'
import { Layers } from 'lucide-react'
import { useQueries } from '@tanstack/react-query'
import { api } from '../../api/client'
import { keys } from '../../api/hooks'
import type { Note } from '../../api/types'
import { Button, Dialog } from '../../components/ui'
import { parseCards } from './parseCards'
import type { Card } from './parseCards'
import './notes.css'

function shuffled<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Session-only practice: shuffle, reveal, Again / Got it, score. Remounted per open. */
function Session({ cards, onClose }: { cards: Card[]; onClose: () => void }) {
  const [deck, setDeck] = useState(() => shuffled(cards))
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [gotIt, setGotIt] = useState(0)

  const done = index >= deck.length
  const card = deck[index]

  function answer(correct: boolean) {
    if (correct) setGotIt((n) => n + 1)
    setIndex((i) => i + 1)
    setRevealed(false)
  }

  function restart() {
    setDeck(shuffled(cards))
    setIndex(0)
    setGotIt(0)
    setRevealed(false)
  }

  if (done) {
    return (
      <div className="practice">
        <p className="practice__score">
          {gotIt} of {deck.length}
        </p>
        <p className="practice__sub">cards marked Got it</p>
        <div className="practice__actions">
          <Button variant="secondary" onClick={restart}>
            Practice again
          </Button>
          <Button onClick={onClose} data-autofocus>
            Done
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="practice">
      <div
        className="practice__progress"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={deck.length}
        aria-valuenow={index}
      >
        <span style={{ width: `${(index / deck.length) * 100}%` }} />
      </div>
      <p className="practice__count">
        Card {index + 1} of {deck.length}
      </p>
      <p className="practice__q">{card.question}</p>
      {revealed ? (
        <>
          <p className="practice__a" aria-live="polite">
            {card.answer}
          </p>
          <div className="practice__actions">
            <Button variant="secondary" onClick={() => answer(false)}>
              Again
            </Button>
            <Button onClick={() => answer(true)} data-autofocus>
              Got it
            </Button>
          </div>
        </>
      ) : (
        <div className="practice__actions">
          <Button onClick={() => setRevealed(true)} data-autofocus>
            Show answer
          </Button>
        </div>
      )}
    </div>
  )
}

export function PracticeDialog({ cards, open, onClose }: { cards: Card[]; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Practice" description="Session only. Nothing is saved.">
      {open && <Session cards={cards} onClose={onClose} />}
    </Dialog>
  )
}

/** "Practice (N)" button for a note body (or several joined). Renders nothing without cards. */
export function PracticeButton({ markdown }: { markdown: string }) {
  const [open, setOpen] = useState(false)
  const cards = useMemo(() => parseCards(markdown), [markdown])
  if (cards.length === 0) return null
  return (
    <>
      <Button variant="secondary" icon={<Layers size={16} />} onClick={() => setOpen(true)}>
        Practice ({cards.length})
      </Button>
      <PracticeDialog cards={cards} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Practice button for a whole course: loads each note's body (shared cache with the note editor) and pools the Q:/A: cards. */
export function CoursePracticeButton({ noteIds }: { noteIds: number[] }) {
  const bodies = useQueries({
    queries: noteIds.map((id) => ({
      queryKey: [...keys.notes, 'detail', id],
      queryFn: () => api<Note>(`/notes/${id}`),
    })),
    combine: (results) => results.map((r) => r.data?.body ?? '').join('\n\n'),
  })
  return <PracticeButton markdown={bodies} />
}
