import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../../api/client'
import { useRestore, useRestorePreview } from '../../api/hooks'
import type { RestoreCounts } from '../../api/types'
import { useToast } from '../../components/ui'
import { formatManila } from '../../lib/dates'
import { Sound } from '../../lib/sound'
import { Button } from '../../nx/Button'
import { useNow } from '../../shell/useNow'
import { ageWords } from './format'

/** "12 tasks, 3 classes, ..." for the confirm step. */
export function describeCounts(c: RestoreCounts): string {
  const part = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  return [
    part(c.tasks, 'task', 'tasks'),
    part(c.schedule, 'class', 'classes'),
    part(c.notes, 'note', 'notes'),
    part(c.reviewCards, 'review card', 'review cards'),
    part(c.focus, 'focus session', 'focus sessions'),
    ...(c.dojoCheckIns === null ? [] : [part(c.dojoCheckIns, 'Dojo check-in', 'Dojo check-ins')]),
    ...(c.careerProgress === null ? [] : [part(c.careerProgress, 'Career item with progress', 'Career items with progress')]),
    ...(c.files == null ? [] : [part(c.files, 'file in the list', 'files in the list') + (c.filesWithoutCopy ? ` (${c.filesWithoutCopy} without a copy on this computer)` : '')]),
    ...(c.highlights == null ? [] : [part(c.highlights, 'highlight', 'highlights')]),
    ...(c.absences == null ? [] : [part(c.absences, 'absence', 'absences')]),
    ...(c.courseLinks == null ? [] : [part(c.courseLinks, 'course link', 'course links')]),
  ].join(', ')
}

/** The counts the preview shows, four to a row. */
const SHOWN: [keyof RestoreCounts, string][] = [
  ['tasks', 'Tasks'],
  ['notes', 'Notes'],
  ['reviewCards', 'Cards'],
  ['dojoCheckIns', 'Check-ins'],
  ['schedule', 'Classes'],
  ['focus', 'Focus'],
  ['careerProgress', 'Career'],
]

/** What is here now, counted the same way as the file: an export of today put through the preview. */
async function countNow(): Promise<RestoreCounts> {
  return api<RestoreCounts>('/restore/preview', { method: 'POST', body: await api<unknown>('/export') })
}

/** "tasks, schedule and notes" */
const inWords = (items: string[]) => `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/** What a restore replaces; a file from before Dojo leaves DOJO_REPLACED alone, and one without a semester keeps the current one. */
const replaced = (data: unknown) => ['tasks', 'schedule', ...((data as { semester?: unknown } | null)?.semester ? ['semester (name and dates)'] : []), 'notes', 'review cards', 'focus sessions']
const DOJO_REPLACED = ['Dojo', 'Career']

function messages(error: unknown): string[] {
  if (error instanceof ApiError) return error.problem?.errors?.file ?? [error.message]
  return [error instanceof Error ? error.message : 'Something went wrong.']
}

/** Settings > Data: pick an export file, see what it holds, then replace the data. The API backs up first. */
export function RestorePanel() {
  const input = useRef<HTMLInputElement>(null)
  const preview = useRestorePreview()
  const restore = useRestore()
  const now = useNow()
  const { toast } = useToast()
  const [file, setFile] = useState<{ name: string; data: unknown; saved: number } | null>(null)
  const [here, setHere] = useState<RestoreCounts | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [done, setDone] = useState<string | null>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const replaceButton = useRef<HTMLButtonElement>(null)
  const confirming = file !== null && preview.data !== undefined
  const wasConfirming = useRef(false)

  // The buttons swap in place, so move focus with them: to "Replace my data" when the preview appears, and back to
  // "Restore from export" when it closes. Otherwise keyboard and screen-reader focus falls back to the page.
  useEffect(() => {
    if (confirming) replaceButton.current?.focus()
    else if (wasConfirming.current) openButton.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  async function pick(picked: File | undefined) {
    setErrors([])
    setDone(null)
    setFile(null)
    if (!picked) return
    let data: unknown
    try {
      data = JSON.parse(await picked.text())
    } catch {
      setErrors([`${picked.name} is not a JSON file.`])
      return
    }
    preview.mutate(data, {
      onSuccess: () => {
        setFile({ name: picked.name, data, saved: picked.lastModified })
        setHere(null)
        // Only for the "now 216" lines: without them the preview still stands.
        countNow().then(setHere, () => {})
      },
      onError: (error) => setErrors(messages(error)),
    })
  }

  function cancel() {
    setFile(null)
    preview.reset()
  }

  function confirm() {
    if (!file) return
    restore.mutate(file.data, {
      onSuccess: (result) => {
        setDone(`Restored ${describeCounts(result.restored)}. Your previous data was backed up as ${result.backup}.`)
        Sound.play('done')
        toast({ message: `Restored from ${formatManila(file.saved, 'd MMM')}`, sub: 'Today was saved first.' })
        cancel()
      },
      onError: (error) => setErrors(messages(error)),
    })
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Export file"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = '' // so picking the same file again still fires
        }}
      />
      {!confirming && (
        <Button ref={openButton} variant="sec" disabled={preview.isPending} onClick={() => input.current?.click()}>
          Choose a file
        </Button>
      )}

      {confirming && (
        <div className="rest" role="group" aria-label="Confirm restore">
          <p>
            <b>{file.name}</b>
            <small>{`saved ${formatManila(file.saved, 'EEE d MMM, HH:mm')}, ${ageWords(file.saved, now)}`}</small>
          </p>
          <dl>
            {SHOWN.map(([key, label]) => {
              const count = preview.data![key]
              if (count === null) return null
              const current = here?.[key]
              return (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{count}</dd>
                  {current != null && <small>{current === count ? 'same as now' : `now ${current}`}</small>}
                </div>
              )
            })}
          </dl>
          <p>
            {preview.data!.dojoCheckIns === null
              ? `Restoring replaces your current ${inWords(replaced(file.data))}. This file is from before Dojo, so Dojo and Career stay as they are.`
              : `Restoring replaces your current ${inWords([...replaced(file.data), ...DOJO_REPLACED])}.`}{' '}
            {preview.data!.files != null &&
              'The list of files and the highlights are replaced too. A backup holds the list of files, not the files. A listed file without its copy says it moved, until you point to it again or take it off the shelf. '}
            {(preview.data!.absences != null || preview.data!.courseLinks != null) && 'Absences and course links are replaced too. '}
            Course codes and titles stay as they are; their marks and colours come from the file, if it has them. A copy of today is saved first.
          </p>
          <div className="acts">
            <Button ref={replaceButton} variant="dang" disabled={restore.isPending} onClick={confirm}>
              Replace with this file
            </Button>
            <Button variant="sec" disabled={restore.isPending} onClick={cancel}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div role="alert" className="t-bad">
        {errors.length > 0 && (
          <ul>
            {errors.slice(0, 5).map((m) => (
              <li key={m}>{m}</li>
            ))}
            {errors.length > 5 && <li>…and {errors.length - 5} more.</li>}
          </ul>
        )}
      </div>
      <p role="status">{done}</p>
    </>
  )
}
