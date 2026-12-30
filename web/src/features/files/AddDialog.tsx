import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { queryString } from '../../api/client'
import { Sound } from '../../lib/sound'
import { Chip } from '../../nx/Chip'
import { Field } from '../../nx/Field'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import { Toggle } from '../../nx/Toggle'
import type { ShelfCourse } from '../../pages/FilesPage'
import { errorText, filesKey, sendFile } from './api'
import { Modal } from './Modal'

/** After a drop or a pick: which course, which week, and whether it is the syllabus. */
export function AddDialog({ files, courses, course, onClose }: { files: File[]; courses: ShelfCourse[]; course: string; onClose: () => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [code, setCode] = useState(course)
  const [week, setWeek] = useState('')
  const [syllabus, setSyllabus] = useState(files.length === 1 && /syllabus|course[\s_-]*guide/i.test(files[0].name))
  const [left, setLeft] = useState(files)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const badWeek = week !== '' && !(Number.isInteger(Number(week)) && Number(week) >= 1 && Number(week) <= 52)

  async function add() {
    if (busy || badWeek) return
    setBusy(true)
    setError(null)
    const failed: File[] = []
    for (const file of left) {
      try {
        await sendFile(`/files${queryString({ courseCode: code, name: file.name, week, syllabus: syllabus || undefined })}`, 'POST', file)
      } catch (e) {
        failed.push(file)
        setError(`${file.name}: ${errorText(e)}`)
      }
    }
    await qc.invalidateQueries({ queryKey: filesKey })
    setBusy(false)
    setLeft(failed)
    if (failed.length === left.length) return void Sound.play('no')
    Sound.play('done')
    void navigate(`/files/${courses.find((c) => c.code === code)!.token}`)
    if (!failed.length) onClose()
  }

  return (
    <Modal label="Add to the shelf" onClose={onClose} onSubmit={() => void add()}>
      <SecHead name="add-a-file/" note={`${left.length} file${left.length === 1 ? '' : 's'}`} />
      <p className="files-names">{left.map((f) => f.name).join(', ')}</p>
      <div className="files-chips" role="group" aria-label="Course">
        {courses.map((c) => (
          <Chip key={c.code} pressed={c.code === code} course={c.token} mark={<CourseMark code={c.code} size={14} color="currentColor" />} onClick={() => setCode(c.code)}>
            {c.code}
          </Chip>
        ))}
      </div>
      <Field label="Week" hint="Leave empty if it has none" type="number" min={1} inputMode="numeric" value={week} onChange={(e) => setWeek(e.target.value)} status={badWeek ? 'bad' : undefined} message={badWeek ? 'The week is between 1 and 52.' : undefined} />
      {files.length === 1 && <Toggle label="This is the syllabus" sub={/\.pdf$/i.test(files[0].name) ? 'Noxyn reads its weeks, grading and dates.' : undefined} checked={syllabus} onChange={setSyllabus} />}
      {error && (
        <p className="files-error" role="alert">
          {error}
        </p>
      )}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? 'Adding' : 'Add to the shelf'}
        </button>
        <button type="button" className="btn sec" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  )
}
