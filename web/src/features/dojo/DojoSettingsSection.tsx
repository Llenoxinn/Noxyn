import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Card, Checkbox, Select, Spinner, useToast } from '../../components/ui'
import type { DojoSettings } from './dojoApi'
import { useDojoSettings, useSaveDojoSettings } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS, WEEKDAYS, WEEKDAY_RULES } from './dojoLib'
import './dojo.css'

/** Settings section: challenges per day, the weekday map and the "My setup" checklist. */
export function DojoSettingsSection() {
  const settings = useDojoSettings()
  return (
    <Card role="region" aria-labelledby="set-dojo" id="dojo">
      <h2 id="set-dojo" className="set-section__title">Dojo</h2>
      {settings.isPending ? (
        <Spinner label="Loading Dojo settings" />
      ) : settings.isError || !settings.data ? (
        <p className="dojo-muted">Could not load Dojo settings.</p>
      ) : (
        <DojoSettingsForm key={JSON.stringify(settings.data)} initial={settings.data} />
      )}
    </Card>
  )
}

function DojoSettingsForm({ initial }: { initial: DojoSettings }) {
  const [count, setCount] = useState(initial.challengeCount)
  const [map, setMap] = useState(initial.weekdayMap)
  const [setup, setSetup] = useState(new Set(initial.setup))
  const save = useSaveDojoSettings()
  const { toast } = useToast()

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate(
      { challengeCount: count, weekdayMap: map, setup: [...setup] },
      {
        onSuccess: () => toast({ message: 'Dojo settings saved. They apply from the next new day.' }),
        onError: () => toast({ message: 'Could not save Dojo settings.', tone: 'danger' }),
      },
    )
  }

  function toggle(value: string, on: boolean) {
    setSetup((s) => {
      const next = new Set(s)
      if (on) next.add(value)
      else next.delete(value)
      return next
    })
  }

  const tools = initial.checklist.filter((e) => !e.manual)
  const manual = initial.checklist.filter((e) => e.manual)

  return (
    <form className="dojo-settings" onSubmit={submit}>
      <Select label="Challenges per day (Solve mode)" value={count} onChange={(e) => setCount(Number(e.target.value))}>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
      </Select>

      <fieldset className="dojo-fieldset">
        <legend className="dojo-subtitle">Category by weekday</legend>
        <p className="dojo-muted dojo-small dojo-lead">Stego / OSINT alternates by week: stego on even ISO weeks, OSINT on odd ones.</p>
        <div className="dojo-weekdays">
          {WEEKDAYS.map((day, i) => (
            <Select key={day} label={day} value={map[i]} onChange={(e) => setMap((m) => m.map((v, j) => (j === i ? e.target.value : v)))}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              {WEEKDAY_RULES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          ))}
        </div>
      </fieldset>

      <fieldset className="dojo-fieldset">
        <legend className="dojo-subtitle">My setup</legend>
        <p className="dojo-muted dojo-small">Items that need an unticked tool or account are not picked. Checking in a setup item as done ticks it for you.</p>
        <div className="dojo-checklist">
          {tools.map((e) => (
            <Checkbox key={e.value} label={e.value} checked={setup.has(e.value)} onChange={(ev) => toggle(e.value, ev.target.checked)} />
          ))}
        </div>
        <p className="dojo-muted dojo-small">Accounts and built-ins (tick once you have them):</p>
        <div className="dojo-checklist">
          {manual.map((e) => (
            <Checkbox key={e.value} label={e.value.replace(/^account:/, 'Account: ')} checked={setup.has(e.value)} onChange={(ev) => toggle(e.value, ev.target.checked)} />
          ))}
        </div>
      </fieldset>

      <div className="set-form__actions">
        <Button type="submit" variant="primary" loading={save.isPending}>Save Dojo settings</Button>
      </div>
    </form>
  )
}
