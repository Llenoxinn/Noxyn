import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useDeleteSlot, useSchedule } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { Badge, Button, CourseDot, Dialog, EmptyState, IconButton, Skeleton, useToast } from '../../components/ui'
import { DAY_NAMES } from './scheduleForm'
import { ScheduleSheet } from './ScheduleSheet'
import { SemesterPanel } from './SemesterPanel'

const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first, like a timetable

export function ScheduleEditor({ addOpen, onAddOpenChange }: { addOpen: boolean; onAddOpenChange: (open: boolean) => void }) {
  const schedule = useSchedule()
  const del = useDeleteSlot()
  const { toast } = useToast()
  const [editing, setEditing] = useState<ScheduleSlot | null>(null)
  const [deleting, setDeleting] = useState<ScheduleSlot | null>(null)
  const sheetOpen = addOpen || editing !== null

  function closeSheet() {
    setEditing(null)
    onAddOpenChange(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await del.mutateAsync(deleting.id)
      toast({ message: `Removed ${deleting.courseCode} class` })
    } catch {
      toast({ message: 'Could not remove the class', tone: 'danger' })
    }
    setDeleting(null)
  }

  const slots = schedule.data ?? []

  return (
    <>
      <SemesterPanel />
      <div className="set-section__bar">
        <p className="set-muted">Weekly classes. They show on the calendar every week between the semester's first and last day.</p>
        <Button variant="primary" icon={<Plus size={16} />} onClick={() => onAddOpenChange(true)}>Add class</Button>
      </div>

      {schedule.isError ? (
        <p role="alert">Could not load the schedule. Is the API running?</p>
      ) : schedule.isPending ? (
        <Skeleton height="6rem" />
      ) : slots.length === 0 ? (
        <EmptyState title="No classes yet" description="Add your lectures and labs to see them on the calendar." />
      ) : (
        DISPLAY_ORDER.map((dow) => {
          const day = slots.filter((s) => s.dayOfWeek === dow)
          if (day.length === 0) return null
          return (
            <section key={dow} className="set-day" aria-labelledby={`day-${dow}`}>
              <h3 id={`day-${dow}`} className="set-day__h">{DAY_NAMES[dow]}</h3>
              <ul className="set-list">
                {day.map((slot) => (
                  <li key={slot.id} className="set-slot">
                    <CourseDot code={slot.courseCode} size={10} />
                    <span className="set-slot__main">
                      <strong>{slot.courseCode}</strong>
                      <span className="set-muted">
                        {slot.startTime}–{slot.endTime}{slot.room ? ` · ${slot.room}` : ''}
                      </span>
                    </span>
                    <Badge>{slot.kind === 'lab' ? 'Lab' : slot.kind === 'lecture' ? 'Lecture' : 'Other'}</Badge>
                    <IconButton label={`Edit ${slot.courseCode} ${DAY_NAMES[dow]} ${slot.startTime}`} icon={<Pencil size={16} />} onClick={() => setEditing(slot)} />
                    <IconButton label={`Delete ${slot.courseCode} ${DAY_NAMES[dow]} ${slot.startTime}`} icon={<Trash2 size={16} />} onClick={() => setDeleting(slot)} />
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      )}

      <ScheduleSheet open={sheetOpen} slot={editing} onClose={closeSheet} />

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this class?"
        description={deleting ? `${deleting.courseCode}, ${DAY_NAMES[deleting.dayOfWeek]} ${deleting.startTime}–${deleting.endTime}. It will disappear from every week.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} data-autofocus>Cancel</Button>
            <Button variant="danger" loading={del.isPending} onClick={confirmDelete}>Delete class</Button>
          </>
        }
      >
        <span />
      </Dialog>
    </>
  )
}
