import { Download } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { exportUrl, useClassroomStatus } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { Badge, Card } from '../components/ui'
import { DojoSettingsSection } from '../features/dojo/DojoSettingsSection'
import { RestorePanel } from '../features/settings/RestorePanel'
import { ScheduleEditor } from '../features/settings/ScheduleEditor'
import '../features/settings/settings.css'
import { ACCENT_PRESETS, THEMES, useAccent, useTheme } from '../lib/theme'
import { useRegisterCommands } from '../shell/commandsRegistry'
import pkg from '../../package.json'

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const { accent, setAccent } = useAccent()
  const classroom = useClassroomStatus()
  const [params, setParams] = useSearchParams()
  const [addOpen, setAddOpen] = useState(() => params.get('addClass') !== null)

  // The palette command on other pages links here with ?addClass=1.
  useEffect(() => {
    if (params.get('addClass')) setParams({}, { replace: true })
  }, [params, setParams])

  const commands = useMemo(
    () => [
      { id: 'schedule.add', label: 'Add class to schedule', group: 'Create', keywords: ['timetable', 'lecture', 'lab'], run: () => setAddOpen(true) },
      { id: 'data.export', label: 'Export data', group: 'Settings', keywords: ['download', 'backup', 'json'], run: () => window.location.assign(exportUrl) },
    ],
    [],
  )
  useRegisterCommands(commands)

  return (
    <>
      <PageHeader title="Settings" />
      <div className="set-page">
        <Card role="region" aria-labelledby="set-schedule">
          <h2 id="set-schedule" className="set-section__title">Class schedule</h2>
          <ScheduleEditor addOpen={addOpen} onAddOpenChange={setAddOpen} />
        </Card>

        <Card role="region" aria-labelledby="set-appearance">
          <h2 id="set-appearance" className="set-section__title">Appearance</h2>
          <fieldset className="theme-fieldset">
            <legend className="sr-only">Theme</legend>
            <div className="theme-grid">
              {THEMES.map((option) => {
                const selected = theme === option.id
                return (
                  <label key={option.id} className={selected ? 'theme-card is-selected' : 'theme-card'}>
                    <input
                      type="radio"
                      name="noxyn-theme"
                      value={option.id}
                      checked={selected}
                      onChange={() => setTheme(option.id)}
                      className="theme-card__input"
                    />
                    <span className="theme-card__swatches" aria-hidden="true">
                      {option.swatches.map((color, idx) => (
                        <span key={idx} className="theme-card__swatch" style={{ background: color }} />
                      ))}
                    </span>
                    <span className="theme-card__label">{option.label}</span>
                    <span className="theme-card__hint">{option.hint}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="accent-picker">
            <div className="accent-picker__head">
              <span className="accent-picker__label">Accent color</span>
              {accent && (
                <button type="button" className="accent-picker__reset" onClick={() => setAccent('')}>
                  Reset to theme default
                </button>
              )}
            </div>
            <div className="accent-swatches" role="group" aria-label="Accent color presets">
              {ACCENT_PRESETS.map((preset) => {
                const active = accent.toLowerCase() === preset.value.toLowerCase()
                return (
                  <button
                    key={preset.value}
                    type="button"
                    className={active ? 'accent-swatch is-selected' : 'accent-swatch'}
                    style={{ background: preset.value }}
                    aria-label={preset.label}
                    aria-pressed={active}
                    title={preset.label}
                    onClick={() => setAccent(preset.value)}
                  />
                )
              })}
              <label className="accent-custom" title="Custom accent color">
                <input
                  type="color"
                  value={accent || '#1f6a47'}
                  onChange={(e) => setAccent(e.target.value)}
                  aria-label="Custom accent color"
                />
                <span>Custom</span>
              </label>
            </div>
          </div>
        </Card>

        <DojoSettingsSection />

        <Card role="region" aria-labelledby="set-data">
          <h2 id="set-data" className="set-section__title">Data</h2>
          <p className="set-muted" style={{ marginBottom: 'var(--space-3)' }}>
            Download everything as one JSON file, or restore from one. Noxyn also backs up the database once a day to %LOCALAPPDATA%\Noxyn\backups and keeps the
            latest 14.
          </p>
          <div className="set-data-actions">
            <a className="ui-btn ui-btn--secondary ui-btn--md set-link" href={exportUrl} download>
              <span className="ui-btn__icon" aria-hidden="true"><Download size={16} /></span>
              Export data
            </a>
            <RestorePanel />
          </div>
        </Card>

        <Card role="region" aria-labelledby="set-about">
          <h2 id="set-about" className="set-section__title">About</h2>
          <dl className="set-about">
            <dt>Version</dt>
            <dd>{pkg.version}</dd>
            <dt>Privacy</dt>
            <dd>Runs locally; nothing leaves this computer.</dd>
            <dt>Google Classroom</dt>
            <dd>
              <Badge tone={classroom.data?.connected ? 'success' : 'neutral'}>{classroom.data?.connected ? 'Connected' : 'Not connected'}</Badge>
            </dd>
          </dl>
        </Card>
      </div>
    </>
  )
}
