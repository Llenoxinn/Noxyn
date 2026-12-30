import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/ui'
import type { MarkId } from '../../design/marks'
import { Sound } from '../../lib/sound'
import { Mark } from '../../nx/Mark'
import { SettingRow } from '../settings/SettingRow'
import { dojoKey, useDojoSettings, useSaveDojoSettings } from './dojoApi'
import type { DojoSettings } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS } from './dojoLib'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** What a day of the week plan can hold, in the order a tap goes through them. */
const PLAN: { value: string; label: string; mark: MarkId }[] = [
  ...CATEGORIES.map((c) => ({ value: c as string, label: CATEGORY_LABELS[c], mark: c as MarkId })),
  { value: 'stego-osint', label: 'Stego / OSINT', mark: 'stego' },
  { value: 'weakest', label: 'Weakest', mark: 'weak' },
  { value: 'review', label: 'Repeat', mark: 'again' },
]

/** Settings: challenges a day, the week plan and what the owner has. Every tap saves. */
export function DojoSettingsSection() {
  const settings = useDojoSettings()
  const qc = useQueryClient()
  const { toast } = useToast()
  const save = useSaveDojoSettings(() => toast({ message: 'Could not save Dojo settings.', tone: 'danger' }))

  if (settings.isPending) return null
  if (settings.isError || !Array.isArray(settings.data?.checklist)) return <p role="alert">Could not load Dojo settings.</p>
  const { challengeCount, weekdayMap, setup, checklist } = settings.data

  /** Shows the change at once. `setup` is only sent when it changed, so a setup check-in is never erased. */
  async function change(next: Partial<DojoSettings>) {
    const key = [...dojoKey, 'settings']
    // A refetch still in flight would draw the old answer over this tap.
    await qc.cancelQueries({ queryKey: key })
    qc.setQueryData<DojoSettings>(key, (old) => old && { ...old, ...next })
    const now = qc.getQueryData<DojoSettings>(key)!
    save.mutate({ challengeCount: now.challengeCount, weekdayMap: now.weekdayMap, ...(next.setup && { setup: next.setup }) })
  }

  return (
    <>
      <SettingRow label="Challenges a day" sub="The belt only needs one.">
        <div className="seg" role="group" aria-label="Challenges a day">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={challengeCount === n} onClick={() => { Sound.play('tap'); void change({ challengeCount: n }) }}>
              {n}
            </button>
          ))}
        </div>
      </SettingRow>
      <SettingRow label="Week plan" sub="Tap a day to change it.">
        <div className="catw">
          {DAYS.map((day, i) => {
            const at = PLAN.findIndex((p) => p.value === weekdayMap[i])
            const plan = PLAN[Math.max(0, at)]
            return (
              <button
                key={day}
                type="button"
                aria-label={`${day}, ${plan.label}`}
                title={plan.value === 'stego-osint' ? 'Stego on even ISO weeks, OSINT on odd ones.' : undefined}
                onClick={() => {
                  Sound.play('tick')
                  void change({ weekdayMap: weekdayMap.map((v, j) => (j === i ? PLAN[(at + 1) % PLAN.length].value : v)) })
                }}
              >
                <small>{day}</small>
                <Mark id={plan.mark} size={28} color="currentColor" />
                <b>{plan.label}</b>
              </button>
            )
          })}
        </div>
      </SettingRow>
      <SettingRow label="What you have" sub="Noxyn skips challenges that need anything unticked.">
        <div className="kit">
          {checklist.map((e) => (
            <label key={e.value}>
              <input
                type="checkbox"
                checked={setup.includes(e.value)}
                onChange={(ev) => void change({ setup: ev.target.checked ? [...setup, e.value] : setup.filter((v) => v !== e.value) })}
              />{' '}
              {e.value.startsWith('account:') ? `${e.value.slice('account:'.length)} account` : e.value}
            </label>
          ))}
        </div>
      </SettingRow>
    </>
  )
}
