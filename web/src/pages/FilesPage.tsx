import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useSemester, useSemesterCourses } from '../api/hooks'
import type { Course } from '../api/types'
import { useToast } from '../components/ui'
import { courseToken } from '../design/themes'
import { errorText, filesKey, sendFile, useFiles } from '../features/files/api'
import { AddDialog } from '../features/files/AddDialog'
import { ACCEPT, uploadProblem } from '../features/files/lib'
import { Modules } from '../features/files/Modules'
import { Reader } from '../features/files/Reader'
import { Shelf } from '../features/files/Shelf'
import { SyllabusPanel } from '../features/files/SyllabusPanel'
import { useTakeOff } from '../features/files/useTakeOff'
import '../features/files/files.css'
import { Loading } from '../nx/icons'
import { State } from '../nx/State'
import { useNow } from '../shell/useNow'
import { semesterWeek } from '../shell/walk'

/** The binder last picked, so /files opens where you left it. */
let lastCourse: string | null = null

export interface ShelfCourse extends Course {
  token: NonNullable<ReturnType<typeof courseToken>>
}

/** /files, /files/:course and /files/:course/:id: a shelf of binders, and the reader. */
export function FilesPage() {
  const { course: param, id } = useParams()
  const files = useFiles()
  const courses = useSemesterCourses()
  const semester = useSemester()
  const week = semesterWeek(semester.data, useNow())
  const qc = useQueryClient()
  const { toast } = useToast()
  const takeOff = useTakeOff()
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<File[]>([])

  const shelf = useMemo(
    () => (courses.data ?? []).flatMap((c) => (courseToken(c.code) ? [{ ...c, token: courseToken(c.code)! }] : [])),
    [courses.data],
  )
  const all = useMemo(() => files.data ?? [], [files.data])
  const course =
    shelf.find((c) => c.token === (param ?? lastCourse)) ??
    shelf.find((c) => all.some((f) => f.courseCode === c.code)) ??
    shelf.find((c) => c.token === 'cmsc141') ??
    shelf[0]

  useEffect(() => {
    if (course) lastCourse = course.token
  }, [course])

  const take = useCallback(
    (list: FileList | File[] | null) => {
      const chosen = Array.from(list ?? [])
      const bad = chosen.map(uploadProblem).find((p) => p)
      if (bad) toast({ tone: 'danger', message: bad })
      setPicked(chosen.filter((f) => !uploadProblem(f)))
    },
    [toast],
  )

  // A file dropped anywhere on the page is added, and never replaces the app with the browser's own viewer.
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      take(e.dataTransfer.files)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [take])

  const pick = useCallback(() => input.current?.click(), [])

  /** "Find it": the chosen file becomes this row's copy again. */
  const replace = useCallback(
    async (fileId: number, file: File) => {
      const problem = uploadProblem(file)
      if (problem) return void toast({ tone: 'danger', message: problem })
      try {
        await sendFile(`/files/${fileId}/content`, 'PUT', file)
      } catch (e) {
        toast({ tone: 'danger', message: errorText(e) })
      }
      await qc.invalidateQueries({ queryKey: filesKey })
    },
    [qc, toast],
  )

  if (files.isError || courses.isError) return <p className="mut files-note">Could not load your files. Check that the API is running.</p>
  if (!files.data || !course) return <Loading />

  const mine = all.filter((f) => f.courseCode === course.code)
  const open = id ? all.find((f) => String(f.id) === id) : undefined
  const syllabus = mine.filter((f) => f.isSyllabus).at(-1)
  const modules = mine.filter((f) => !f.isSyllabus)

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose files"
        onChange={(e) => {
          take(e.target.files)
          e.target.value = '' // so picking the same file again still fires
        }}
      />
      {open ? (
        <Reader key={open.id} file={open} course={shelf.find((c) => c.code === open.courseCode) ?? course} onReplace={(i, f) => void replace(i, f)} onTakeOff={(f) => void takeOff(f)} />
      ) : id ? (
        <State kind={404} />
      ) : all.length === 0 ? (
        <State kind="files" on={[pick]} />
      ) : (
        <>
          <Shelf courses={shelf} files={all} current={course.token} onPick={pick} />
          {mine.length === 0 ? (
            <div className="cols one">
              <State kind="shelf" small course={course.code} on={[pick]} />
            </div>
          ) : (
            <div className="filesx" style={{ ['--c' as string]: `var(--${course.token})`, ['--onc' as string]: `var(--on-${course.token})` }}>
              <SyllabusPanel file={syllabus} course={course} week={week} onPick={pick} onReplace={(i, f) => void replace(i, f)} onTakeOff={(f) => void takeOff(f)} />
              <Modules files={modules} course={course.token} thisWeek={week?.week ?? null} />
            </div>
          )}
        </>
      )}
      {picked.length > 0 && <AddDialog key={picked.map((f) => f.name).join()} files={picked} courses={shelf} course={course.code} onClose={() => setPicked([])} />}
    </>
  )
}
