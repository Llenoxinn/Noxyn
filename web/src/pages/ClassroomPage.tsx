import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ApiError } from '../api/client'
import { useClassroomAnnouncements, useClassroomCoursework, useClassroomStatus, useCreateTask } from '../api/hooks'
import type { ClassroomItem } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { Badge, Button, Card, CourseDot, EmptyState, Skeleton, useToast } from '../components/ui'
import { groupByCourse } from '../features/classroom/group'
import { formatManila } from '../lib/dates'
import './ClassroomPage.css'

const STATE_LABEL: Record<ClassroomItem['state'], string> = { assigned: 'Assigned', turned_in: 'Turned in', graded: 'Graded' }

function CourseHeading({ code }: { code: string }) {
  return (
    <h3 className="classroom-course">
      <CourseDot code={code} /> {code}
    </h3>
  )
}

export function ClassroomPage() {
  const status = useClassroomStatus()
  const coursework = useClassroomCoursework()
  const announcements = useClassroomAnnouncements()
  const createTask = useCreateTask()
  const { toast } = useToast()
  const [added, setAdded] = useState<Set<string>>(new Set())

  function addAsTask(item: ClassroomItem) {
    createTask.mutate(
      { title: item.title, courseCode: item.courseCode, dueAt: item.dueAt, type: 'assignment', priority: 'normal' },
      {
        onSuccess: () => {
          setAdded((s) => new Set(s).add(item.id))
          toast({ message: `Added "${item.title}" as a task` })
        },
        onError: (e) => toast({ message: e instanceof ApiError ? 'Could not add the task. Check the fields and try again.' : 'Could not reach the local API.', tone: 'danger' }),
      },
    )
  }

  const work = Array.isArray(coursework.data) ? groupByCourse(coursework.data) : []
  const news = Array.isArray(announcements.data) ? groupByCourse(announcements.data) : []

  return (
    <>
      <PageHeader title="Classroom" subtitle="Sample data until Google Classroom is connected." />

      <Card className="classroom-card" aria-labelledby="classroom-status">
        <div className="classroom-card__head">
          <h2 id="classroom-status">{status.data?.connected ? 'Connected' : 'Not connected'}</h2>
          <Badge tone="warning">{status.data?.connected ? 'Connected' : 'Set up later'}</Badge>
        </div>
        <p>
          Connecting will let Noxyn read your courses, coursework and announcements from Google Classroom, using your
          school account. It is read-only: Noxyn never turns anything in or changes anything in Classroom.
        </p>
        <p className="classroom-muted">
          Setup is planned for later. The steps are in <code>docs/specs/m0-classroom-spike.md</code>. Until then everything
          below is sample data and nothing leaves this computer.
        </p>
      </Card>

      <section className="classroom-section" aria-labelledby="classroom-work">
        <h2 id="classroom-work">Coursework</h2>
        {coursework.isPending ? (
          <Skeleton height="3rem" />
        ) : coursework.isError ? (
          <p role="alert" className="classroom-muted">Could not load sample coursework.</p>
        ) : work.length === 0 ? (
          <EmptyState title="No sample coursework" />
        ) : (
          work.map((g) => (
            <div key={g.courseCode} className="classroom-group">
              <CourseHeading code={g.courseCode} />
              <ul className="classroom-list">
                {g.items.map((item) => (
                  <li key={item.id} className="classroom-row">
                    <div className="classroom-row__main">
                      <span className="classroom-row__title">{item.title}</span>
                      <span className="classroom-muted">{item.dueAt ? `Due ${formatManila(item.dueAt, 'EEE, MMM d, h:mm a')}` : 'No due date'}</span>
                    </div>
                    <div className="classroom-row__badges">
                      <Badge tone="accent">Sample</Badge>
                      <Badge>{STATE_LABEL[item.state]}</Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Plus size={14} />}
                      disabled={added.has(item.id) || createTask.isPending}
                      aria-label={`Add "${item.title}" as task`}
                      onClick={() => addAsTask(item)}
                    >
                      {added.has(item.id) ? 'Added' : 'Add as task'}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="classroom-section" aria-labelledby="classroom-news">
        <h2 id="classroom-news">Announcements</h2>
        {announcements.isPending ? (
          <Skeleton height="3rem" />
        ) : announcements.isError ? (
          <p role="alert" className="classroom-muted">Could not load sample announcements.</p>
        ) : news.length === 0 ? (
          <EmptyState title="No sample announcements" />
        ) : (
          news.map((g) => (
            <div key={g.courseCode} className="classroom-group">
              <CourseHeading code={g.courseCode} />
              <ul className="classroom-list">
                {g.items.map((a) => (
                  <li key={a.id} className="classroom-row">
                    <div className="classroom-row__main">
                      <span>{a.text}</span>
                      <span className="classroom-muted">{formatManila(a.postedAt, 'MMM d, h:mm a')}</span>
                    </div>
                    <div className="classroom-row__badges">
                      <Badge tone="accent">Sample</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  )
}
