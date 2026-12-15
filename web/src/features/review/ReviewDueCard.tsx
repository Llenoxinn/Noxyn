import { Link } from 'react-router'
import { useReviewStats } from '../../api/hooks'
import { Card } from '../../components/ui'
import './review.css'

/** Today page card: how many flashcards are due, with a Start link. Renders nothing when none are due. */
export function ReviewDueCard() {
  const stats = useReviewStats()
  const total = stats.data?.total ?? 0
  if (total === 0) return null
  return (
    <Card className="review-due">
      <p className="review-due__text">
        <strong>{total === 1 ? '1 card due' : `${total} cards due`}</strong>
        <span>Spaced review of your note flashcards</span>
      </p>
      <Link to="/review" className="ui-btn ui-btn--primary ui-btn--md">
        Start
      </Link>
    </Card>
  )
}
