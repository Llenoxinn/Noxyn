/** Exam mode: one exam, its notes and the time left. */
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTasks } from '../api/hooks'
import { courseToken } from '../design/themes'
import '../features/exam/exam.css'
import { ExamPlanView } from '../features/exam/ExamPlanView'
import { wait } from '../features/exam/examWords'
import { Chip } from '../nx/Chip'
import { Loading } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { State } from '../nx/State'
import { useShell } from '../shell/ShellContext'
import { useNow } from '../shell/useNow'

/** /exam?task=12. Without a task it opens the next exam. */
export function ExamPage() {
  const [params, setParams] = useSearchParams()
  const { openTaskSheet } = useShell()
  const now = useNow()
  const [openedAt] = useState(() => Date.now())
  const tasks = useTasks({ status: 'open' })
  if (tasks.isPending) return <Loading />
  if (!tasks.data) return <State kind="asleep" on={[() => void tasks.refetch()]} />

  const exams = (Array.isArray(tasks.data) ? tasks.data : []).filter((t) => t.type === 'exam')
  const picked = exams.find((t) => String(t.id) === params.get('task'))
  // Tasks arrive sorted by due date, undated last. The next one still ahead wins over a past one left open.
  const exam = picked ?? exams.find((t) => t.dueAt && Date.parse(t.dueAt) > openedAt) ?? exams[0]
  if (!exam) return <State kind="exam" on={[openTaskSheet]} />

  return (
    <>
      <div className="chips" role="group" aria-label="Exam">
        {exams.map((t) => {
          const on = t.id === exam.id
          return (
            <Chip
              key={t.id}
              pressed={on}
              course={courseToken(t.courseCode) ?? undefined}
              mark={t.courseCode && <CourseMark code={t.courseCode} size={14} color={on ? 'currentColor' : undefined} />}
              count={wait(t.dueAt, now)}
              onClick={() => setParams({ task: String(t.id) }, { replace: true })}
            >
              {t.title}
            </Chip>
          )
        })}
      </div>
      <ExamPlanView key={exam.id} taskId={exam.id} />
    </>
  )
}
