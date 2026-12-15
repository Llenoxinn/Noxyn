import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Timer } from 'lucide-react'
import { Card } from '../../components/ui'
import { useFocusStats } from './focusApi'
import { formatMinutes, last7Range } from './focusLib'
import './focus.css'

/** Today's one-line focus summary: total study time over the last 7 Manila days. */
export function FocusWeekCard() {
  const [now] = useState(() => new Date())
  const range = useMemo(() => last7Range(now), [now])
  const stats = useFocusStats(range)
  const minutes = stats.data?.totalMinutes ?? 0

  return (
    <Card>
      <Link to="/focus" className="focus-week">
        <Timer size={18} aria-hidden="true" />
        <span className="focus-week__label">Focus, last 7 days</span>
        <span className="focus-week__value">{stats.isPending ? '…' : formatMinutes(minutes)}</span>
      </Link>
    </Card>
  )
}
