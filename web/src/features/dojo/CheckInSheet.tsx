import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { Button, Input, SegmentedControl, Sheet, Textarea, useToast } from '../../components/ui'
import type { DojoItem, DojoStatus } from './dojoApi'
import { useDojoCheckIn, usePromoteCheckIn } from './dojoApi'
import { LEARNED_MAX, learnedLabel, statusLabel, validateCheckIn } from './dojoLib'
import type { CheckInForm } from './dojoLib'
import { WarningBadges } from './ItemLink'

/** Check-in for one item: status plus the reflection. After saving, a toast offers to promote it to a DOJO note. */
export function CheckInSheet({ item, open, onClose }: { item: DojoItem | null; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open && item !== null} onClose={onClose} title="Check in" description={item ? `${item.platform}: ${item.title}` : undefined}>
      {item && <CheckInFormBody key={item.id} item={item} onDone={onClose} />}
    </Sheet>
  )
}

function CheckInFormBody({ item, onDone }: { item: DojoItem; onDone: () => void }) {
  const [form, setForm] = useState<CheckInForm>({ status: 'solved', learned: '', stuck: '', minutes: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const checkIn = useDojoCheckIn()
  const promote = usePromoteCheckIn()
  const { toast } = useToast()
  const navigate = useNavigate()
  const set = (patch: Partial<CheckInForm>) => setForm((f) => ({ ...f, ...patch }))

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateCheckIn(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    checkIn.mutate(
      {
        itemId: item.id,
        status: form.status,
        learned: form.learned.trim() || undefined,
        stuck: form.status === 'attempted' ? form.stuck.trim() || undefined : undefined,
        minutes: form.minutes.trim() ? Number(form.minutes) : undefined,
      },
      {
        onSuccess: (saved) => {
          onDone()
          if (saved.status === 'skipped') {
            toast({ message: 'Skipped. It comes back from tomorrow.' })
            return
          }
          toast({
            message: 'Checked in',
            duration: 12000,
            action: {
              label: 'Save as note',
              onClick: () =>
                promote.mutate(saved.id, {
                  onSuccess: (note) => toast({ message: 'Saved to DOJO notes', action: { label: 'Open', onClick: () => navigate(`/notes/${note.id}`) } }),
                  onError: () => toast({ message: 'Could not save the note.', tone: 'danger' }),
                }),
            },
          })
        },
        onError: (error) => setErrors(error instanceof ApiError ? lowerKeys(error.fieldErrors) : { form: 'Could not save the check-in. Is the API running?' }),
      },
    )
  }

  const statuses: DojoStatus[] = item.kind === 'writeup' || item.kind === 'setup' ? ['solved', 'skipped'] : ['solved', 'attempted', 'skipped']

  return (
    <form className="dojo-checkin" onSubmit={submit} noValidate>
      <WarningBadges item={item} />
      <SegmentedControl
        label="Status"
        value={form.status}
        onChange={(status) => set({ status })}
        options={statuses.map((s) => ({ value: s, label: statusLabel(item.kind, s) }))}
      />
      {form.status !== 'skipped' && (
        <>
          <Textarea
            label={learnedLabel(item.kind)}
            hint={`${form.learned.trim().length}/${LEARNED_MAX}`}
            rows={3}
            value={form.learned}
            onChange={(e) => set({ learned: e.target.value })}
            error={errors.learned}
            data-autofocus
          />
          {form.status === 'attempted' && (
            <Textarea label="Where I got stuck" rows={3} value={form.stuck} onChange={(e) => set({ stuck: e.target.value })} error={errors.stuck} />
          )}
          <Input label="Minutes spent" type="number" inputMode="numeric" min={1} max={600} value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} error={errors.minutes} />
        </>
      )}
      {form.status === 'attempted' && <p className="dojo-muted">It comes back in 3 days. A second attempt unlocks the writeup.</p>}
      {errors.form && <p role="alert" className="dojo-error">{errors.form}</p>}
      <div className="dojo-checkin__actions">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" loading={checkIn.isPending}>Save</Button>
      </div>
    </form>
  )
}

function lowerKeys(errors: Record<string, string>) {
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k.charAt(0).toLowerCase() + k.slice(1), v]))
}
