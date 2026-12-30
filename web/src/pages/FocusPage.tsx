import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCompleteTask, useTasks } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { useToast } from '../components/ui'
import { courseToken } from '../design/themes'
import { FocusTower } from '../features/focus/FocusTower'
import { useFocusSessions, useFocusStats } from '../features/focus/focusApi'
import { formatClock, formatMinutes, last7Range } from '../features/focus/focusLib'
import { useFocusTimer } from '../features/focus/FocusTimerContext'
import { dueGroupKey, formatManila, manilaDateKey } from '../lib/dates'
import { Sound } from '../lib/sound'
import { Beads } from '../nx/Beads'
import type { BeadOption } from '../nx/Beads'
import { CourseMark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'
import { City } from '../nx/viz/City'
import type { CityBlock } from '../nx/viz/City'

const LENGTHS = [15, 25, 50] as const
type FocusLength = (typeof LENGTHS)[number]

function sessionMinutes(startedAt: string, endedAt: string): number {
  return Math.max(1, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000))
}

function taskDueSub(task: TaskItem, now: Date): string {
  if (!task.dueAt) return task.courseCode ?? 'No due date'
  const group = dueGroupKey(task.dueAt, now)
  if (group === 'overdue') return 'carried over'
  if (group === 'today') return `due today, ${formatManila(task.dueAt, 'HH:mm')}`
  return `due ${formatManila(task.dueAt, 'EEE d, HH:mm')}`
}

export function FocusPage() {
  const timer = useFocusTimer()
  const { state, remainingMs } = timer
  const { toast } = useToast()
  const [searchParams] = useSearchParams()
  const completeTask = useCompleteTask()
  const tasks = useTasks({ status: 'open' })

  const [now] = useState(() => new Date())
  const range = useMemo(() => last7Range(now), [now])
  const stats = useFocusStats(range)
  const sessions = useFocusSessions(range)

  const [focusLen, setFocusLen] = useState<FocusLength>(25)
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const [confirmCut, setConfirmCut] = useState(false)

  const openTasks = useMemo(() => (tasks.data ?? []).filter((t) => t.completedAt === null), [tasks.data])
  const paramTaskId = useMemo(() => {
    const raw = searchParams.get('task')
    if (!raw) return null
    const id = Number.parseInt(raw, 10)
    return Number.isFinite(id) ? id : null
  }, [searchParams])

  const displayedTasks = useMemo(() => {
    const sorted = [...openTasks].sort((a, b) => {
      if (a.dueAt && b.dueAt) return Date.parse(a.dueAt) - Date.parse(b.dueAt)
      if (a.dueAt) return -1
      if (b.dueAt) return 1
      return a.id - b.id
    })
    const urgent = sorted.slice(0, 4)
    if (paramTaskId !== null) {
      const requested = openTasks.find((t) => t.id === paramTaskId)
      if (requested && !urgent.some((t) => t.id === requested.id)) {
        return [requested, ...urgent.slice(0, 3)]
      }
    }
    return urgent
  }, [openTasks, paramTaskId])

  const selectedKey = useMemo(() => {
    if (pickedKey !== null && (pickedKey === '' || displayedTasks.some((t) => String(t.id) === pickedKey))) {
      return pickedKey
    }
    if (paramTaskId !== null && displayedTasks.some((t) => t.id === paramTaskId)) {
      return String(paramTaskId)
    }
    return displayedTasks.length > 0 ? String(displayedTasks[0].id) : ''
  }, [pickedKey, displayedTasks, paramTaskId])

  const selectedTask = useMemo(
    () => displayedTasks.find((t) => String(t.id) === selectedKey),
    [displayedTasks, selectedKey],
  )
  const selectedToken = courseToken(selectedTask?.courseCode)

  const taskOptions = useMemo<BeadOption<string>[]>(() => {
    if (displayedTasks.length === 0) {
      return [{ value: '', label: 'No specific task' }]
    }
    return displayedTasks.map((t) => ({
      value: String(t.id),
      label: t.title,
      sub: taskDueSub(t, now),
      mark: <CourseMark code={t.courseCode} size={21} />,
    }))
  }, [displayedTasks, now])

  const todayDateKey = useMemo(() => manilaDateKey(now), [now])
  const sessionList = useMemo(() => sessions.data ?? [], [sessions.data])

  const cityBlocks = useMemo<CityBlock[]>(() => {
    return [...sessionList]
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
      .map((s) => ({
        course: courseToken(s.courseCode),
        minutes: sessionMinutes(s.startedAt, s.endedAt),
        day: manilaDateKey(s.startedAt) === todayDateKey ? 'today' : formatManila(s.startedAt, 'EEE'),
      }))
  }, [sessionList, todayDateKey])

  const { todayBlocks, todayMinutes } = useMemo(() => {
    const today = sessionList.filter((s) => manilaDateKey(s.startedAt) === todayDateKey)
    return {
      todayBlocks: today.length,
      todayMinutes: today.reduce((sum, s) => sum + sessionMinutes(s.startedAt, s.endedAt), 0),
    }
  }, [sessionList, todayDateKey])

  const phase = state.phase
  const config = phase === 'idle' ? null : state.config
  const totalMs = (config?.focusMin ?? 0) * 60_000
  const elapsedMin = phase !== 'idle' ? Math.floor(Math.max(0, totalMs - remainingMs) / 60_000) : 0
  const leftSec = Math.ceil(Math.max(0, remainingMs) / 1000)
  const isLast = phase === 'running' && leftSec <= 60

  const prevElapsedRef = useRef(elapsedMin)
  useEffect(() => {
    if (phase === 'running' && elapsedMin > prevElapsedRef.current) {
      Sound.play('tick', 'timer')
    }
    prevElapsedRef.current = elapsedMin
  }, [phase, elapsedMin])

  function chooseTask(value: string) {
    setPickedKey(value)
    Sound.play('tap')
  }

  function chooseLen(len: FocusLength) {
    setFocusLen(len)
    Sound.play('tap')
  }

  function begin() {
    setConfirmCut(false)
    timer.start({
      focusMin: focusLen,
      breakMin: 5,
      courseCode: selectedTask?.courseCode ?? null,
      taskId: selectedTask?.id ?? null,
    })
    Sound.play('done')
  }

  function handleStop() {
    if (elapsedMin >= 1) {
      if (phase === 'running') timer.pause()
      setConfirmCut(true)
      Sound.play('undo')
    } else {
      setConfirmCut(false)
      timer.discard()
      Sound.play('undo')
    }
  }

  const weekTotal = stats.data?.totalMinutes ?? 0
  const blockCount = sessionList.length

  if (phase === 'idle') {
    return (
      <>
        <div className="fready">
          <section>
            <p className="path">
              {todayBlocks} {todayBlocks === 1 ? 'block' : 'blocks'} today, {formatMinutes(todayMinutes)}
            </p>
            <h1>
              What gets the
              <br />
              next {focusLen} minutes?
            </h1>
            <Beads label="Task" options={taskOptions} value={selectedKey} onChange={chooseTask} />
            <div className="acts">
              <div className="seg" role="group" aria-label="Length">
                {LENGTHS.map((n) => (
                  <button key={n} type="button" aria-pressed={focusLen === n} onClick={() => chooseLen(n)}>
                    {n} min
                  </button>
                ))}
              </div>
              <button type="button" className="btn pri" onClick={begin}>
                Start
              </button>
            </div>
          </section>
          <div className="scene lot">
            <FocusTower lit={0} total={focusLen} courseToken={selectedToken} running={false} />
            <p>{focusLen} dark windows. One lights up every minute.</p>
          </div>
        </div>

        <section className="skyline">
          <SecHead
            name="last-7-days/"
            note={`${formatMinutes(weekTotal)} in ${blockCount} ${blockCount === 1 ? 'block' : 'blocks'}, every lit window is a minute`}
          >
            <Link className="lnk" to="/poster?kind=focus">
              Make a poster
            </Link>
          </SecHead>
          <City blocks={cityBlocks} width={1340} height={250} labels />
          <ul className="legend row">
            {(stats.data?.byCourse ?? []).map((row) => (
              <li key={row.courseCode ?? 'none'}>
                <CourseMark code={row.courseCode} size={14} />
                {row.courseCode ?? 'No course'}
                <b>{formatMinutes(row.minutes)}</b>
              </li>
            ))}
          </ul>
        </section>
      </>
    )
  }

  const activeConfig = state.config
  const activeCourse = activeConfig.courseCode
  const activeToken = courseToken(activeCourse)
  const activeTask = activeConfig.taskId !== null ? openTasks.find((t) => t.id === activeConfig.taskId) : undefined
  const clock = formatClock(remainingMs)
  const inCut = confirmCut && (phase === 'running' || phase === 'paused')
  const sceneKey = inCut ? 'cut' : phase === 'running' ? 'run' : phase === 'paused' ? 'pause' : 'rest'
  const sceneClass = ['fscene', `is-${sceneKey}`, isLast && !inCut ? 'is-last' : ''].filter(Boolean).join(' ')

  let headline: string
  let subline: string
  if (inCut) {
    headline = `${elapsedMin} ${elapsedMin === 1 ? 'minute' : 'minutes'} still count.`
    subline = 'A shorter building is still a building.'
  } else if (phase === 'running') {
    if (isLast) {
      headline = 'Last window.'
      subline = 'Finish the line you are on.'
    } else {
      headline = `${elapsedMin} lit, ${Math.max(0, activeConfig.focusMin - elapsedMin)} to go.`
      subline = 'Everything else can wait.'
    }
  } else if (phase === 'paused') {
    headline = 'Lights held.'
    subline = `Paused at ${clock}. The building waits.`
  } else {
    headline = 'Lights out.'
    subline = 'Stand up. Look at something far away.'
  }

  const timerLabel = phase === 'break' ? 'Break' : phase === 'paused' ? 'Paused' : 'Focus'

  return (
    <div className={sceneClass}>
      <div className="sky" aria-hidden="true">
        <City blocks={cityBlocks} width={1440} height={210} dark />
      </div>
      <section>
        <p className="path">
          <CourseMark code={activeCourse} size={21} color="currentColor" />
          {activeTask ? activeTask.title : activeCourse ?? 'Focus block'}
        </p>
        <div className="clock" id="clock" role="timer" aria-label={`${timerLabel}, ${clock} left`}>
          {clock}
        </div>
        <h2 id="fsay">{headline}</h2>
        <p>{subline}</p>
        <div className="acts">
          {inCut ? (
            <>
              <button
                type="button"
                className="btn onink"
                onClick={() => {
                  setConfirmCut(false)
                  timer.stop()
                  Sound.play('done')
                  toast({ message: `${elapsedMin} ${elapsedMin === 1 ? 'minute' : 'minutes'} kept` })
                }}
              >
                Keep the {elapsedMin} {elapsedMin === 1 ? 'minute' : 'minutes'}
              </button>
              <button
                type="button"
                className="btn inkline"
                onClick={() => {
                  setConfirmCut(false)
                  timer.resume()
                  Sound.play('done')
                }}
              >
                Carry on
              </button>
              <button
                type="button"
                className="btn inkline"
                onClick={() => {
                  setConfirmCut(false)
                  timer.discard()
                  Sound.play('undo')
                }}
              >
                Throw it away
              </button>
            </>
          ) : phase === 'break' ? (
            <>
              <button
                type="button"
                className="btn onink"
                onClick={() => {
                  setConfirmCut(false)
                  timer.start({
                    focusMin: 25,
                    breakMin: 5,
                    courseCode: activeConfig.courseCode,
                    taskId: activeConfig.taskId,
                  })
                  Sound.play('done')
                }}
              >
                Back to it
              </button>
              <button
                type="button"
                className="btn inkline"
                onClick={() => {
                  setConfirmCut(false)
                  timer.skip()
                  Sound.play('undo')
                }}
              >
                Done for now
              </button>
              {activeConfig.taskId !== null && (
                <button
                  type="button"
                  className="btn inkline"
                  disabled={completeTask.isPending}
                  onClick={() => {
                    const id = activeConfig.taskId
                    if (id === null) return
                    setConfirmCut(false)
                    completeTask.mutate({ id, completed: true })
                    timer.skip()
                    Sound.play('done')
                    toast({
                      message: 'Done',
                      sub: activeTask?.title,
                      mark: <CourseMark code={activeCourse} size={21} />,
                    })
                  }}
                >
                  Mark the task done
                </button>
              )}
            </>
          ) : (
            <>
              {phase === 'running' ? (
                <button
                  type="button"
                  className="btn onink"
                  onClick={() => {
                    timer.pause()
                    Sound.play('undo')
                  }}
                >
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  className="btn onink"
                  onClick={() => {
                    timer.resume()
                    Sound.play('done')
                  }}
                >
                  Resume
                </button>
              )}
              <button
                type="button"
                className="btn inkline"
                onClick={() => {
                  timer.addMinutes(5)
                  Sound.play('tap')
                }}
              >
                Add 5 min
              </button>
              <button type="button" className="btn inkline" onClick={handleStop}>
                Stop
              </button>
            </>
          )}
        </div>
      </section>
      <div className="tw">
        <FocusTower
          lit={phase === 'break' ? activeConfig.focusMin : elapsedMin}
          total={activeConfig.focusMin}
          courseToken={activeToken}
          running={phase === 'running' && !inCut}
        />
      </div>
    </div>
  )
}
