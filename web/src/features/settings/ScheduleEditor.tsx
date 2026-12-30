import { Fragment, useState } from 'react'
import { useDeleteSlot, useSchedule, useSemester, useSemesterCourses } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { useToast } from '../../components/ui'
import { courseToken } from '../../design/themes'
import { Button } from '../../nx/Button'
import { Mark } from '../../nx/Mark'
import { classRange, meetings, weekIndex } from './format'
import { DAY_NAMES } from './scheduleForm'
import { ScheduleSheet } from './ScheduleSheet'
import { SettingsDialog } from './SettingsDialog'

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const KINDS = { lecture: 'lecture', lab: 'lab', other: 'other class' }

/** One row per course, as the design draws it. Each meeting is a button that opens its class. */
export function ScheduleEditor({ addOpen, onAddOpenChange }: { addOpen: boolean; onAddOpenChange: (open: boolean) => void }) {
  const schedule = useSchedule()
  const semester = useSemester()
  const courses = useSemesterCourses()
  const del = useDeleteSlot()
  const { toast } = useToast()
  const [editing, setEditing] = useState<ScheduleSlot | null>(null)
  const [deleting, setDeleting] = useState<ScheduleSlot | null>(null)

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

  const slots = Array.isArray(schedule.data) ? schedule.data : []
  const order = Array.isArray(courses.data) ? courses.data.map((c) => c.code) : []
  const codes = [...new Set(slots.map((s) => s.courseCode))].sort((a, b) => order.indexOf(a) - order.indexOf(b))

  const meet = (slot: ScheduleSlot, text: string) => (
    <button
      type="button"
      className="meet"
      title={`Edit this ${KINDS[slot.kind]}`}
      aria-label={`Edit ${slot.courseCode} ${DAY_NAMES[slot.dayOfWeek]} ${slot.startTime}, ${KINDS[slot.kind]}`}
      onClick={() => setEditing(slot)}
    >
      {text}
    </button>
  )

  return (
    <>
      {schedule.isError ? (
        <p role="alert">Could not load the schedule. Is the API running?</p>
      ) : schedule.isPending ? null : slots.length === 0 ? (
        <p className="nosched">No classes yet. Add your lectures and labs to see them on the calendar.</p>
      ) : (
        <ul className="sched">
          {codes.map((code) => {
            const id = courseToken(code)
            const mine = slots.filter((s) => s.courseCode === code)
            const rooms = [...new Set(mine.map((s) => s.room).filter(Boolean))].join(', ')
            const range = classRange(mine, semester.data)
            return (
              <li key={code} style={id ? { ['--c' as string]: `var(--${id})`, ['--onc' as string]: `var(--on-${id})` } : undefined}>
                <span className="wk7" aria-hidden="true">
                  {WEEK.map((day, i) => (
                    <i key={day} className={mine.some((s) => weekIndex(s.dayOfWeek) === i) ? 'on' : ''}>
                      {day[0]}
                    </i>
                  ))}
                </span>
                <b>
                  {id && <Mark id={id} size={14} />} {code}
                </b>
                <span>
                  {meetings(mine).map((group, g) => (
                    <Fragment key={group.time}>
                      {g > 0 && <br />}
                      {group.slots.length === 1
                        ? meet(group.slots[0], `${WEEK[weekIndex(group.slots[0].dayOfWeek)]} ${group.time}`)
                        : (
                          <>
                            {group.slots.map((s, i) => (
                              <Fragment key={s.id}>
                                {i > 0 && ', '}
                                {meet(s, WEEK[weekIndex(s.dayOfWeek)])}
                              </Fragment>
                            ))}{' '}
                            {group.time}
                          </>
                        )}
                    </Fragment>
                  ))}
                </span>
                <small>{rooms || 'no room yet'}</small>
                <small className={range ? 't-soon' : ''}>{range ?? 'whole semester'}</small>
              </li>
            )
          })}
        </ul>
      )}
      <Button variant="sec" onClick={() => onAddOpenChange(true)}>Add a class</Button>

      <ScheduleSheet
        open={addOpen || editing !== null}
        slot={editing}
        onClose={closeSheet}
        onDelete={editing ? () => { setDeleting(editing); closeSheet() } : undefined}
      />

      {deleting && (
        <SettingsDialog title="Delete this class?" onClose={() => setDeleting(null)}>
          <div className="setform">
            <p>{`${deleting.courseCode}, ${DAY_NAMES[deleting.dayOfWeek]} ${deleting.startTime} to ${deleting.endTime}. It will disappear from every week.`}</p>
            <div className="acts">
              <Button variant="dang" disabled={del.isPending} onClick={confirmDelete}>Delete class</Button>
              <Button variant="sec" data-autofocus onClick={() => setDeleting(null)}>Cancel</Button>
            </div>
          </div>
        </SettingsDialog>
      )}
    </>
  )
}
