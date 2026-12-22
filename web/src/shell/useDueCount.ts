import { useReviewStats } from '../api/hooks'

/** How many review cards are due now; 0 while loading. */
export function useDueCount() {
  const stats = useReviewStats()
  return stats.data?.byCourse?.reduce((sum, c) => sum + c.due, 0) ?? 0
}
