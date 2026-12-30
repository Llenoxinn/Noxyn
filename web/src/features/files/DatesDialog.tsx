import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/client'
import { keys } from '../../api/hooks'
import type { Semester, TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { Field } from '../../nx/Field'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import { Checkbox } from '../../nx/Segmented'
import type { ShelfCourse } from '../../pages/FilesPage'
import { errorText } from './api'
import type { SyllabusDate } from './api'
import { alreadyAdded, dueAtFor, inSemester } from './lib'
import { Modal } from './Modal'

/** The dates as they were read, to check and correct before any becomes a task. */
export function DatesDialog({ dates, tasks, semester, course, onClose }: { dates: SyllabusDate[]; tasks: TaskItem[]; semester: Semester | undefined; course: ShelfCourse; onClose: () => void }) {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [rows, setRows] = useState(() => dates.map((d) => ({ ...d, on: inSemester(d.date, semester) && !alreadyAdded(d, tasks) })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = rows.filter((r) => r.on && r.date)

  const change = (i: number, over: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...over } : r)))
  const refresh = () => qc.invalidateQueries({ queryKey: keys.tasks })

  async function add() {
    if (busy || !chosen.length) return
    setBusy(true)
    setError(null)
    const made: number[] = []
    try {
      for (const r of chosen) {
        const task = await api<TaskItem>('/tasks', { method: 'POST', body: { title: r.title, courseCode: course.code, type: r.type, priority: 'normal', dueAt: dueAtFor(r.date) } })
        made.push(task.id)
        // Unticked as it goes, so trying again after a failure cannot add it twice.
        setRows((all) => all.map((x) => (x.title === r.title && x.date === r.date ? { ...x, on: false } : x)))
      }
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
      await refresh()
      return
    }
    await refresh()
    Sound.play('done')
    toast({
      message: `${made.length} date${made.length === 1 ? '' : 's'} added`,
      sub: chosen.map((r) => r.title).join(', '),
      mark: <CourseMark code={course.code} size={21} />,
      action: {
        label: 'Undo',
        onClick: () => {
          Promise.all(made.map((id) => api(`/tasks/${id}`, { method: 'DELETE' })))
            .catch(() => toast({ tone: 'danger', message: 'That did not save.' }))
            .finally(refresh)
        },
      },
    })
    onClose()
  }

  return (
    <Modal label="Check the dates" onClose={onClose} onSubmit={() => void add()}>
      <SecHead name="check-the-dates/" note={`due at 23:59, ${course.code}`} />
      <ul className="files-dates">
        {rows.map((r, i) => (
          <li key={i}>
            <Checkbox checked={r.on} aria-label={r.title} onClick={() => change(i, { on: !r.on })} />
            <b>{r.title}</b>
            <Field label={`Date of ${r.title}`} type="date" value={r.date} onChange={(e) => change(i, { date: e.target.value })} />
          </li>
        ))}
      </ul>
      {error && (
        <p className="files-error" role="alert">
          {error}
        </p>
      )}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy || !chosen.length}>
          Add to Tasks
        </button>
        <button type="button" className="btn sec" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  )
}
