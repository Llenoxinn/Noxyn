import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTasks } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { Button, EmptyState, Select, Skeleton } from '../components/ui'
import { ExamPlanView } from '../features/exam/ExamPlanView'
import { formatManila } from '../lib/dates'
import { useShell } from '../shell/ShellContext'

/** /exam?task=12. Without a task it opens the next exam. */
export function ExamPage() {
  const [params, setParams] = useSearchParams()
  const { openTaskSheet } = useShell()
  const [openedAt] = useState(() => Date.now())
  const tasks = useTasks({ status: 'open' })
  const exams = (Array.isArray(tasks.data) ? tasks.data : []).filter((t) => t.type === 'exam')
  const picked = exams.find((t) => String(t.id) === params.get('task'))
  // Tasks arrive sorted by due date, undated last. The next one still ahead wins over a past one left open.
  const exam = picked ?? exams.find((t) => t.dueAt && Date.parse(t.dueAt) > openedAt) ?? exams[0]

  return (
    <>
      <PageHeader
        title="Exam mode"
        subtitle="One exam, its notes, and the time left"
        actions={
          exams.length > 0 && (
            <Select label="Exam" value={String(exam.id)} onChange={(e) => setParams({ task: e.target.value }, { replace: true })}>
              {exams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}{t.dueAt ? ` (${formatManila(t.dueAt, 'MMM d')})` : ''}
                </option>
              ))}
            </Select>
          )
        }
      />
      {tasks.isPending ? (
        <Skeleton height="12rem" />
      ) : tasks.isError ? (
        <EmptyState title="Could not load exams" description="Check that the local API is running, then reload." />
      ) : !exam ? (
        <EmptyState
          icon={<GraduationCap size={22} />}
          title="No exams coming up"
          description="Add a task with the type Exam and it shows up here."
          action={<Button variant="primary" onClick={openTaskSheet}>New task</Button>}
        />
      ) : (
        <ExamPlanView key={exam.id} taskId={exam.id} />
      )}
    </>
  )
}
