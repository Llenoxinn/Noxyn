import { useSearchParams } from 'react-router'
import { useCourses, useReviewDue, useReviewStats } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, Select, Skeleton } from '../components/ui'
import { ReviewSession } from '../features/review/ReviewSession'
import { formatManila } from '../lib/dates'
import '../features/review/review.css'

/** /review?course=CMSC%20141. Works through a snapshot of the cards due now. */
export function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const course = params.get('course') ?? ''
  const due = useReviewDue(course || undefined)
  const stats = useReviewStats()
  const courses = useCourses()

  const dueByCourse = new Map((stats.data?.byCourse ?? []).map((c) => [c.courseCode, c.due]))
  const courseList = Array.isArray(courses.data) ? courses.data : []

  function pickCourse(code: string) {
    setParams(code ? { course: code } : {}, { replace: true })
  }

  return (
    <>
      <PageHeader
        title="Review"
        subtitle="Flashcards from the Q: and A: lines in your notes"
        actions={
          <Select label="Course" value={course} onChange={(e) => pickCourse(e.target.value)}>
            <option value="">All courses</option>
            {courseList.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({dueByCourse.get(c.code) ?? 0} due)
              </option>
            ))}
          </Select>
        }
      />
      {due.isPending ? (
        <Skeleton height="12rem" />
      ) : due.isError ? (
        <EmptyState title="Could not load cards" description="Check that the local API is running, then reload." />
      ) : !Array.isArray(due.data) || due.data.length === 0 ? (
        <EmptyState
          title="Nothing due"
          description={
            stats.data?.nextDueAt
              ? `Next review ${formatManila(stats.data.nextDueAt, 'EEE, MMM d')}.`
              : 'Write Q: and A: lines in a note and they become cards.'
          }
        />
      ) : (
        // The key restarts the session when the course filter changes; later refetches never reshuffle it.
        <ReviewSession key={course} cards={due.data} nextDueAt={stats.data?.nextDueAt ?? null} />
      )}
    </>
  )
}
