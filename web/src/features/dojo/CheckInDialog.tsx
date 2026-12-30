import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { Field } from '../../nx/Field'
import { Segmented } from '../../nx/Segmented'
import type { DojoItem, DojoStatus } from './dojoApi'
import { useDojoCheckIn, usePromoteCheckIn } from './dojoApi'
import { LEARNED_MAX, learnedLabel, statusLabel, validateCheckIn } from './dojoLib'
import type { CheckInForm } from './dojoLib'
import { Modal } from './Modal'
import { Warnings } from './OutLink'

/** Check-in for one item: status plus the reflection. After saving, the slip offers to promote it to a DOJO note. */
export function CheckInDialog({ item, onClose, onSaved }: { item: DojoItem; onClose: () => void; onSaved: (itemId: string) => void }) {
  const [form, setForm] = useState<CheckInForm>({ status: 'solved', learned: '', stuck: '', minutes: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const checkIn = useDojoCheckIn()
  const { toast } = useToast()
  const navigate = useNavigate()
  const promote = usePromoteCheckIn({
    onSuccess: (note) => toast({ message: 'Saved to DOJO notes', action: { label: 'Open', onClick: () => navigate(`/notes/${note.id}`) } }),
    onError: () => toast({ message: 'Could not save the note.', tone: 'danger' }),
  })
  const set = (patch: Partial<CheckInForm>) => setForm((f) => ({ ...f, ...patch }))
  const bad = (key: string) => (errors[key] ? { status: 'bad' as const, message: errors[key] } : {})

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateCheckIn(form)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      Sound.play('no')
      return
    }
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
          onSaved(item.id)
          if (saved.status === 'skipped') {
            toast({ message: 'Skipped. It comes back from tomorrow.' })
            return
          }
          const onRack = saved.status === 'solved' && item.kind === 'challenge'
          Sound.play(onRack ? 'gong' : 'done')
          toast({ message: onRack ? 'Bow. That one is on the rack.' : 'Checked in', duration: 12000, action: { label: 'Save as note', onClick: () => promote.mutate(saved.id) } })
        },
        onError: (error) => setErrors(error instanceof ApiError ? lowerKeys(error.fieldErrors) : { form: 'Could not save the check-in. Is the API running?' }),
      },
    )
  }

  const statuses: DojoStatus[] = item.kind === 'writeup' || item.kind === 'setup' ? ['solved', 'skipped'] : ['solved', 'attempted', 'skipped']

  return (
    <Modal name="Check in" onClose={onClose}>
      <p className="mut">{item.platform}: {item.title}<Warnings item={item} /></p>
      <form className="vars" onSubmit={submit} noValidate>
        <Segmented label="Status" value={form.status} onChange={(status) => set({ status })} options={statuses.map((s) => ({ value: s, label: statusLabel(item.kind, s) }))} />
        {form.status !== 'skipped' && (
          <>
            <Field label={learnedLabel(item.kind)} hint={`${form.learned.trim().length} of ${LEARNED_MAX}`} value={form.learned} onChange={(e) => set({ learned: e.target.value })} data-autofocus {...bad('learned')} />
            {form.status === 'attempted' && <Field label="Where I got stuck" value={form.stuck} onChange={(e) => set({ stuck: e.target.value })} {...bad('stuck')} />}
            <Field label="Minutes spent" type="number" inputMode="numeric" min={1} value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} {...bad('minutes')} />
          </>
        )}
        {form.status === 'attempted' && <p className="mut">It comes back in 3 days. A second attempt unlocks the writeup.</p>}
        {errors.form && <p role="alert" style={{ color: 'var(--danger)' }}>{errors.form}</p>}
        <div className="acts">
          <button type="submit" className="btn pri" disabled={checkIn.isPending}>Save</button>
          <button type="button" className="btn sec" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}

function lowerKeys(errors: Record<string, string>) {
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k.charAt(0).toLowerCase() + k.slice(1), v]))
}
