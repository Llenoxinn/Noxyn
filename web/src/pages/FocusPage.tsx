import { useMemo, useState } from 'react'
import { Coffee, Pause, Play, SkipForward, Square } from 'lucide-react'
import { useCourses, useTasks } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { Button, Card, Checkbox, EmptyState, Input, SegmentedControl, Select, Skeleton } from '../components/ui'
import { FocusBars } from '../features/focus/FocusBars'
import { useFocusStats } from '../features/focus/focusApi'
import { formatClock, formatMinutes, weekRange } from '../features/focus/focusLib'
import { useFocusTimer } from '../features/focus/FocusTimerContext'
import '../features/focus/focus.css'

type Preset = '25' | '50' | 'custom'

const PRESETS = [
  { value: '25' as const, label: '25 / 5' },
  { value: '50' as const, label: '50 / 10' },
  { value: 'custom' as const, label: 'Custom' },
]

const clampInt = (text: string, min: number, max: number) => {
  const n = Number.parseInt(text, 10)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null
}

export function FocusPage() {
  const timer = useFocusTimer()
  const { state, remainingMs } = timer
  const courses = useCourses()
  const [preset, setPreset] = useState<Preset>('25')
  const [customFocus, setCustomFocus] = useState('30')
  const [customBreak, setCustomBreak] = useState('5')
  const [courseCode, setCourseCode] = useState('')
  const [taskId, setTaskId] = useState('')
  const tasks = useTasks({ status: 'open', courseCode: courseCode || undefined })
  const [now] = useState(() => new Date())
  const stats = useFocusStats(useMemo(() => weekRange(now), [now]))

  const focusMin = preset === '25' ? 25 : preset === '50' ? 50 : clampInt(customFocus, 1, 240)
  const breakMin = preset === '25' ? 5 : preset === '50' ? 10 : clampInt(customBreak, 0, 60)
  const valid = focusMin !== null && breakMin !== null

  const phase = state.phase
  const isBreak = phase === 'break'
  const config = phase === 'idle' ? null : state.config
  const total = (isBreak ? config?.breakMin : config?.focusMin) ?? 0
  const progress = total > 0 ? 1 - remainingMs / (total * 60_000) : 0
  const phaseLabel = phase === 'idle' ? 'Ready' : phase === 'paused' ? 'Paused' : isBreak ? 'Break' : 'Focus'
  const activeCourse = config?.courseCode
  const openTasks = (tasks.data ?? []).filter((t) => t.completedAt === null)
  const activeTask = config?.taskId ? (tasks.data ?? []).find((t) => t.id === config.taskId) : undefined

  function begin() {
    if (!valid) return
    timer.start({ focusMin, breakMin, courseCode: courseCode || null, taskId: taskId ? Number(taskId) : null })
  }

  function chooseTask(value: string) {
    setTaskId(value)
    const task = openTasks.find((t) => String(t.id) === value)
    if (task?.courseCode && !courseCode) setCourseCode(task.courseCode)
  }

  const weekTotal = stats.data?.totalMinutes ?? 0

  return (
    <>
      <PageHeader title="Focus" subtitle="One block at a time. Your time is saved when a block ends." />

      <Card>
        <div className={`focus-timer focus-timer--${phase}`}>
          <p className="focus-timer__phase">
            {phaseLabel}
            {phase !== 'idle' && activeCourse ? ` · ${activeCourse}` : ''}
            {activeTask ? ` · ${activeTask.title}` : ''}
          </p>
          <p className="focus-timer__time" role="timer" aria-label={`${phaseLabel}, ${formatClock(remainingMs)} left`}>
            {formatClock(phase === 'idle' ? (focusMin ?? 25) * 60_000 : remainingMs)}
          </p>
          <div className="focus-timer__bar" aria-hidden="true">
            <div className="focus-timer__fill" style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress))})` }} />
          </div>
          <p className="sr-only" aria-live="polite">{phase === 'idle' ? '' : `${phaseLabel} ${phase === 'paused' ? '' : 'running'}`}</p>

          <div className="focus-timer__actions">
            {phase === 'idle' && (
              <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={begin} disabled={!valid}>Start</Button>
            )}
            {phase === 'running' && (
              <Button variant="primary" size="lg" icon={<Pause size={18} />} onClick={timer.pause}>Pause</Button>
            )}
            {phase === 'paused' && (
              <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={timer.resume}>Resume</Button>
            )}
            {isBreak && (
              <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={begin} disabled={!valid}>Start next</Button>
            )}
            {phase !== 'idle' && (
              <Button variant="secondary" size="lg" icon={isBreak ? <Coffee size={18} /> : <SkipForward size={18} />} onClick={timer.skip}>
                {isBreak ? 'Skip break' : 'Skip to break'}
              </Button>
            )}
            {phase !== 'idle' && (
              <Button variant="ghost" size="lg" icon={<Square size={16} />} onClick={timer.stop}>Stop</Button>
            )}
          </div>
        </div>
      </Card>

      {(phase === 'idle' || isBreak) && (
        <section className="focus-setup" aria-label="Session setup">
          <SegmentedControl label="Preset (focus / break minutes)" options={PRESETS} value={preset} onChange={setPreset} />
          {preset === 'custom' && (
            <div className="focus-setup__row">
              <Input label="Focus (min)" type="number" inputMode="numeric" min={1} max={240} value={customFocus} onChange={(e) => setCustomFocus(e.target.value)} error={focusMin === null ? 'Enter 1 to 240' : undefined} />
              <Input label="Break (min)" type="number" inputMode="numeric" min={0} max={60} value={customBreak} onChange={(e) => setCustomBreak(e.target.value)} error={breakMin === null ? 'Enter 0 to 60' : undefined} />
            </div>
          )}
          <div className="focus-setup__row">
            <Select label="Course" value={courseCode} onChange={(e) => { setCourseCode(e.target.value); setTaskId('') }}>
              <option value="">No course</option>
              {(courses.data ?? []).map((c) => (
                <option key={c.code} value={c.code}>{c.code}</option>
              ))}
            </Select>
            <Select label="Task (optional)" value={taskId} onChange={(e) => chooseTask(e.target.value)}>
              <option value="">No task</option>
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </Select>
          </div>
        </section>
      )}

      <Checkbox label="Beep when a block ends" checked={timer.soundOn} onChange={(e) => timer.setSoundOn(e.target.checked)} />

      <section className="focus-stats" aria-label="This week">
        <div className="focus-stats__head">
          <h2>This week</h2>
          {stats.data && <span className="focus-stats__total">{formatMinutes(weekTotal)}</span>}
        </div>
        {stats.isPending ? (
          <Skeleton height="4rem" />
        ) : stats.isError ? (
          <p className="focus-stats__empty">Could not load focus stats.</p>
        ) : stats.data.byCourse.length === 0 ? (
          <EmptyState title="No focus time yet this week" description="Finish a block and it shows up here." />
        ) : (
          <FocusBars stats={stats.data} />
        )}
      </section>
    </>
  )
}
