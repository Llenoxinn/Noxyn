import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useSaveSemester, useSemester } from '../../api/hooks'
import type { Semester } from '../../api/types'
import { Button, Input, useToast } from '../../components/ui'

/** The semester's first and last day. Classes without their own dates show on the calendar only between them. */
export function SemesterPanel() {
  const semester = useSemester()
  if (semester.isPending) return null
  if (semester.isError) return <p role="alert">Could not load the semester. Is the API running?</p>
  // Remount when the saved dates change (e.g. after a restore), so the inputs never hold stale dates.
  return <SemesterForm key={`${semester.data.startDate}|${semester.data.endDate}`} saved={semester.data} />
}

function SemesterForm({ saved }: { saved: Semester }) {
  const save = useSaveSemester()
  const { toast } = useToast()
  const [start, setStart] = useState(saved.startDate ?? '')
  const [end, setEnd] = useState(saved.endDate ?? '')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (start && end && end < start) return setError('The last day must be on or after the first.')
    try {
      // No name field yet: send the saved name back, or the PUT would clear it.
      await save.mutateAsync({ startDate: start || null, endDate: end || null, name: saved.name })
      toast({ message: 'Semester saved' })
    } catch (e) {
      setError(e instanceof ApiError ? Object.values(e.fieldErrors)[0] ?? e.message : 'Could not save. Is the API running?')
    }
  }

  return (
    <form className="set-semester" onSubmit={submit} noValidate aria-label="Semester">
      <div className="set-form__row">
        <Input label="First day" type="date" value={start} onChange={(e) => { setStart(e.target.value); setError(null) }} />
        <Input label="Last day" type="date" value={end} error={error} onChange={(e) => { setEnd(e.target.value); setError(null) }} />
      </div>
      <Button type="submit" loading={save.isPending}>Save semester</Button>
    </form>
  )
}
