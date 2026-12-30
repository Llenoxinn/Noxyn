import { useState } from 'react'
import { SecHead } from '../nx/SecHead'
import { APPS } from '../data/apps'
import './AppsPage.css'

const newTab = { target: '_blank', rel: 'noopener noreferrer' }

export function AppsPage() {
  const [more, setMore] = useState(false)
  return (
    <div className="cols">
      <section>
        <h1 className="sr-only">Apps</h1>
        <SecHead name="apps/" note="your other projects">
          <button type="button" className="lnk" aria-expanded={more} onClick={() => setMore(!more)}>Details</button>
        </SecHead>
        <ul className="plain">
          {APPS.map((app) => (
            <li key={app.id}>
              <a href={app.liveUrl ?? app.repoUrl} {...newTab}>
                <b>
                  {app.name}{' '}
                  <svg className="lu" width={14} height={14} viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  </svg>
                </b>
                <small>{app.description}</small>
              </a>
              {more && (
                <p className="appmore">
                  <a className="lnk" href={app.repoUrl} aria-label={`${app.name} on GitHub (new tab)`} {...newTab}>GitHub</a>
                  {!app.liveUrl && <span>Not deployed.{app.localFolder && ` Local folder: ${app.localFolder}.`}</span>}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
