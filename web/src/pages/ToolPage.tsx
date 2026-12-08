import { Suspense } from 'react'
import { Wrench } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, Spinner } from '../components/ui'
import { useLauncherCommands } from '../data/launcherCommands'
import { getTool } from '../data/tools'
import './ToolPage.css'

/** /tools/:tool. Each tool is lazy-loaded, so sql.js and mermaid download only when needed. */
export function ToolPage() {
  const { tool = '' } = useParams()
  const def = getTool(tool)
  useLauncherCommands()

  if (!def) {
    return (
      <>
        <PageHeader title="Tool not found" />
        <EmptyState
          icon={<Wrench size={22} />}
          title="There is no tool with that name"
          description={`"${tool}" is not one of the course tools.`}
          action={<Link to="/">Back to Today</Link>}
        />
      </>
    )
  }

  const Tool = def.component
  return (
    <>
      <PageHeader title={def.name} subtitle={def.description} />
      <p className="tool-page__back">
        <Link to={`/courses/${encodeURIComponent(def.courseCode)}`}>{def.courseCode}</Link>
      </p>
      <Suspense fallback={<div className="tool-page__loading"><Spinner label={`Loading ${def.name}`} /></div>}>
        <Tool />
      </Suspense>
    </>
  )
}
