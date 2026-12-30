import { useSearchParams } from 'react-router'
import { useReviewDue, useReviewStats } from '../api/hooks'
import { ReviewSession } from '../features/review/ReviewSession'
import { Loading } from '../nx/icons'
import { State } from '../nx/State'

const NONE = { total: 0, byCourse: [], nextDueAt: null }

/** /review?course=CMSC%20141. Works through a snapshot of the cards due now. */
export function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const course = params.get('course') ?? ''
  const due = useReviewDue(course || undefined)
  const stats = useReviewStats()
  const narrowed = useReviewStats(course || undefined)

  if (due.isError) return <State kind="asleep" on={[() => void due.refetch()]} />
  // Not from the cache: cards answered on the last visit must not be asked again.
  if (!due.data || !due.isFetchedAfterMount) return <Loading />
  return (
    // The key restarts the session when the course changes; later refetches never reshuffle it.
    <ReviewSession
      key={course}
      cards={Array.isArray(due.data) ? due.data : []}
      stats={stats.data}
      // Without the numbers the cards can still be worked through, so a failure only empties the drawings.
      counts={narrowed.isError ? NONE : narrowed.data}
      course={course}
      onCourse={(code) => setParams(code ? { course: code } : {}, { replace: true })}
    />
  )
}
