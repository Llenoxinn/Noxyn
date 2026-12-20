import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useClassSchedule, useTasks } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { Button, IconButton, SegmentedControl, Skeleton } from '../components/ui'
import { DayPanel } from '../features/calendar/DayPanel'
import { DayView } from '../features/calendar/DayView'
import { MonthGrid } from '../features/calendar/MonthGrid'
import { WeekAgenda, WeekGrid } from '../features/calendar/WeekView'
import '../features/calendar/calendar.css'
import { addDays, addMonths, formatDayKey, tasksByDay, weekRange } from '../lib/calendar'
import type { DayKey } from '../lib/calendar'
import { todayKey } from '../lib/dates'
import { useRegisterCommands } from '../shell/commandsRegistry'

type View = 'month' | 'week' | 'day'

export function CalendarPage() {
  const navigate = useNavigate()
  const today = todayKey()
  const [view, setView] = useState<View>('month')
  const [focusKey, setFocusKey] = useState<DayKey>(today)
  const [openKey, setOpenKey] = useState<DayKey | null>(null)
  const tasks = useTasks()
  const schedule = useClassSchedule()

  const tasksMap = useMemo(() => tasksByDay(tasks.data ?? []), [tasks.data])
  const slots = useMemo(() => schedule.data ?? [], [schedule.data])
  const days = useMemo(() => weekRange(focusKey), [focusKey])

  const commands = useMemo(
    () => [
      { id: 'calendar.month', label: 'Calendar: month view', group: 'Calendar', keywords: ['grid'], run: () => setView('month') },
      { id: 'calendar.week', label: 'Calendar: week view', group: 'Calendar', keywords: ['schedule'], run: () => setView('week') },
      { id: 'calendar.day', label: 'Calendar: day view', group: 'Calendar', keywords: ['timeline', 'inbox', 'time block'], run: () => setView('day') },
      { id: 'calendar.today', label: 'Calendar: jump to today', group: 'Calendar', run: () => setFocusKey(todayKey()) },
      { id: 'schedule.add', label: 'Add class to schedule', group: 'Create', keywords: ['timetable', 'lecture', 'lab'], run: () => navigate('/settings?addClass=1') },
    ],
    [navigate],
  )
  useRegisterCommands(commands)

  const step = (dir: 1 | -1) => setFocusKey((k) => (view === 'month' ? addMonths(k, dir) : addDays(k, dir * (view === 'day' ? 1 : 7))))
  const title =
    view === 'month'
      ? formatDayKey(focusKey, 'MMMM yyyy')
      : view === 'day'
        ? formatDayKey(focusKey, 'EEEE, d MMMM yyyy')
        : `${formatDayKey(days[0], 'd MMM')} – ${formatDayKey(days[6], 'd MMM yyyy')}`
  const unit = view
  const inbox = useMemo(() => (tasks.data ?? []).filter((t) => !t.dueAt && !t.completedAt), [tasks.data])
  const loading = tasks.isPending || schedule.isPending
  const failed = tasks.isError || schedule.isError

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Classes repeat weekly. Times are Asia/Manila."
        actions={
          <SegmentedControl<View>
            label="Calendar view"
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: 'Month' },
              { value: 'week', label: 'Week' },
              { value: 'day', label: 'Day' },
            ]}
          />
        }
      />
      <div className="cal-toolbar">
        <div className="cal-toolbar__nav">
          <IconButton label={`Previous ${unit}`} icon={<ChevronLeft size={18} />} variant="secondary" onClick={() => step(-1)} />
          <IconButton label={`Next ${unit}`} icon={<ChevronRight size={18} />} variant="secondary" onClick={() => step(1)} />
          <Button onClick={() => setFocusKey(today)}>Today</Button>
        </div>
        <h2 className="cal-title" aria-live="polite">{title}</h2>
      </div>

      {failed ? (
        <p role="alert">Could not load your calendar. Is the API running?</p>
      ) : loading ? (
        <Skeleton height="28rem" />
      ) : view === 'month' ? (
        <MonthGrid focusKey={focusKey} today={today} tasksMap={tasksMap} slots={slots} onFocusKey={setFocusKey} onOpen={setOpenKey} />
      ) : view === 'day' ? (
        <DayView dayKey={focusKey} today={today} tasksMap={tasksMap} slots={slots} inbox={inbox} />
      ) : (
        <>
          <WeekGrid days={days} today={today} tasksMap={tasksMap} slots={slots} onOpenDay={setOpenKey} />
          <WeekAgenda days={days} today={today} tasksMap={tasksMap} slots={slots} onOpenDay={setOpenKey} />
        </>
      )}

      <DayPanel dayKey={openKey} onClose={() => setOpenKey(null)} tasksMap={tasksMap} slots={slots} />
    </>
  )
}
