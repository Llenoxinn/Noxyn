import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { useRestore, useRestorePreview } from '../../api/hooks'
import type { RestoreCounts } from '../../api/types'
import { Button } from '../../components/ui'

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
  ].join(', ')
}

function messages(error: unknown): string[] {
  if (error instanceof ApiError) return error.problem?.errors?.file ?? [error.message]
  return [error instanceof Error ? error.message : 'Something went wrong.']
}

/** Settings > Data: pick an export file, see what it holds, then replace the data. The API backs up first. */
export function RestorePanel() {
  const input = useRef<HTMLInputElement>(null)
  const preview = useRestorePreview()
  const restore = useRestore()
  const [file, setFile] = useState<{ name: string; data: unknown } | null>(null)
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
      onSuccess: () => setFile({ name: picked.name, data }),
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
        cancel()
      },
      onError: (error) => setErrors(messages(error)),
    })
  }

  return (
    <div className="set-restore">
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
        <Button ref={openButton} icon={<Upload size={16} />} loading={preview.isPending} onClick={() => input.current?.click()}>
          Restore from export
        </Button>
      )}

      {confirming && (
        <div className="set-restore__confirm" role="group" aria-label="Confirm restore">
          <p>
            <strong>{file.name}</strong> has {describeCounts(preview.data!)}.
          </p>
          <p className="set-muted">
            {preview.data!.dojoCheckIns === null
              ? 'Restoring replaces your current tasks, schedule, notes, review cards and focus sessions. This file is from before Dojo, so Dojo and Career stay as they are.'
              : 'Restoring replaces your current tasks, schedule, notes, review cards, focus sessions, Dojo and Career.'}{' '}
            Course codes and titles stay as they are; their marks and colours come from the file, if it has them. A backup of the database is saved first.
          </p>
          <div className="set-restore__actions">
            <Button ref={replaceButton} variant="danger" loading={restore.isPending} onClick={confirm}>
              Replace my data
            </Button>
            <Button variant="ghost" disabled={restore.isPending} onClick={cancel}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div role="alert" className="set-restore__error">
        {errors.length > 0 && (
          <ul>
            {errors.slice(0, 5).map((m) => (
              <li key={m}>{m}</li>
            ))}
            {errors.length > 5 && <li>…and {errors.length - 5} more.</li>}
          </ul>
        )}
      </div>
      <p role="status" className="set-muted">
        {done}
      </p>
    </div>
  )
}
