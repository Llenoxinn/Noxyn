import { exportUrl, useBackupInfo } from '../../api/hooks'
import { useToast } from '../../components/ui'
import { Button } from '../../nx/Button'
import { TickIcon } from '../../nx/icons'
import { useNow } from '../../shell/useNow'
import { backupLine } from './format'
import { IcsImportPanel } from '../import/IcsImportPanel'
import { RestorePanel } from './RestorePanel'
import { SettingRow } from './SettingRow'

export function DataSection() {
  const backup = useBackupInfo()
  const now = useNow()
  const { toast } = useToast()
  const folder = backup.data?.folder
  const last = backup.data?.lastBackupAt

  async function copy(path: string) {
    try {
      await navigator.clipboard.writeText(path)
      toast({ message: 'Path copied', sub: 'Paste it in File Explorer.' })
    } catch {
      toast({ message: 'Copy is blocked here', tone: 'danger' })
    }
  }

  return (
    <>
      <SettingRow label="Daily backup" sub="Keeps the latest 14 copies.">
        {backup.isError ? (
          <p role="alert">Could not check the backups. Is the API running?</p>
        ) : last ? (
          <>
            <div className="baks" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={{ ['--i' as string]: i }} />
              ))}
            </div>
            <p>
              <TickIcon /> {backupLine(last, now)}
            </p>
          </>
        ) : (
          backup.data && <p>No backup yet. Noxyn makes one each day.</p>
        )}
      </SettingRow>
      <SettingRow label="Backup folder">
        {folder && (
          <p className="path2">
            <span>{folder}</span>
            <Button variant="sec" onClick={() => void copy(folder)}>Copy path</Button>
          </p>
        )}
      </SettingRow>
      <SettingRow label="Calendar file" sub="Deadlines from an .ics file you exported yourself. The same file again adds nothing twice.">
        <IcsImportPanel />
      </SettingRow>
      <SettingRow label="Export" sub="Everything in one JSON file.">
        <a className="btn sec" href={exportUrl} download>Export data</a>
      </SettingRow>
      <SettingRow label="Restore" sub="You see what is inside before anything changes.">
        <RestorePanel />
      </SettingRow>
    </>
  )
}
