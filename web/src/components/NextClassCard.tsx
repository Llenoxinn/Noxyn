import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSchedule } from '../api/hooks'
import { formatCountdown, nextClass } from '../lib/schedule'
import { Card, CourseDot, Skeleton } from './ui'
import './next-class.css'

/** "CMSC 141 in 42 min · Room" from the schedule, or "No more classes today". */
export function NextClassCard({ now: nowProp, courseCode }: { now?: Date; courseCode?: string }) {
  const schedule = useSchedule()
  const [tick, setTick] = useState(() => new Date())
  useEffect(() => {
    if (nowProp) return
    const id = setInterval(() => setTick(new Date()), 30_000)
    return () => clearInterval(id)
  }, [nowProp])
  const now = nowProp ?? tick

  if (schedule.isPending) return <Skeleton height="4.5rem" />
  const next = schedule.data ? nextClass(courseCode ? schedule.data.filter((s) => s.courseCode === courseCode) : schedule.data, now) : null

  return (
    <Card className="next-class" aria-label="Next class">
      <CalendarClock size={20} aria-hidden="true" className="next-class__icon" />
      {next ? (
        <p className="next-class__text">
          <CourseDot code={next.slot.courseCode} />{' '}
          <strong>{next.slot.courseCode}</strong>{' '}
          <span className="next-class__when">{next.ongoing ? `until ${next.slot.endTime}` : formatCountdown(next.minutesUntil)}</span>
          {next.slot.room && <span className="next-class__room"> · {next.slot.room}</span>}
          <span className="next-class__time"> · {next.slot.startTime}–{next.slot.endTime}</span>
        </p>
      ) : (
        <p className="next-class__text">{schedule.isError ? 'Could not load the schedule' : 'No more classes today'}</p>
      )}
    </Card>
  )
}
