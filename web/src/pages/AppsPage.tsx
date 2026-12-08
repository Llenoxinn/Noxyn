import { ExternalLink, Code } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Badge, Card } from '../components/ui'
import { APPS } from '../data/apps'
import { useLauncherCommands } from '../data/launcherCommands'
import './AppsPage.css'

export function AppsPage() {
  useLauncherCommands()
  return (
    <>
      <PageHeader title="Apps" subtitle="Your other projects." />
      <ul className="apps-grid">
        {APPS.map((app) => (
          <li key={app.id}>
            <Card className="app-card" aria-labelledby={`app-${app.id}`}>
              <div className="app-card__head">
                <h2 id={`app-${app.id}`}>{app.name}</h2>
                {!app.liveUrl && <Badge tone="warning">Not deployed</Badge>}
              </div>
              <p className="app-card__desc">{app.description}</p>
              {app.localFolder && <p className="app-card__meta">Local folder: <code>{app.localFolder}</code></p>}
              <div className="app-card__actions">
                {app.liveUrl && (
                  <a className="ui-btn ui-btn--primary ui-btn--md app-card__link" href={app.liveUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${app.name} (new tab)`}>
                    Open <ExternalLink size={14} aria-hidden="true" />
                  </a>
                )}
                <a className="ui-btn ui-btn--secondary ui-btn--md app-card__link" href={app.repoUrl} target="_blank" rel="noopener noreferrer" aria-label={`${app.name} on GitHub (new tab)`}>
                  <Code size={14} aria-hidden="true" /> GitHub
                </a>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </>
  )
}
