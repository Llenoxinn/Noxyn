import { Fragment } from 'react'
import { Link } from 'react-router'
import { SecHead } from '../../nx/SecHead'
import type { StoredFile } from './api'
import { groupByWeek, progress, rowText } from './lib'

export function Modules({ files, course, thisWeek }: { files: StoredFile[]; course: string; thisWeek: number | null }) {
  return (
    <section>
      <SecHead name="modules/" note={`${files.length} file${files.length === 1 ? '' : 's'}`} />
      {groupByWeek(files, thisWeek).map((group) => (
        <Fragment key={group.title}>
          <h4>{group.title}</h4>
          <ul className="fl2">
            {group.files.map((f) => {
              const { small, em } = rowText(f)
              return (
                <li key={f.id}>
                  <Link to={`/files/${course}/${f.id}`}>
                    <span className="sheeti" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <u style={{ height: `${progress(f)}%` }} />
                      <b>{f.kind.slice(0, 3)}</b>
                    </span>
                    <span>
                      <b>{f.name}</b>
                      <small>{small}</small>
                    </span>
                    <em>{em}</em>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Fragment>
      ))}
    </section>
  )
}
