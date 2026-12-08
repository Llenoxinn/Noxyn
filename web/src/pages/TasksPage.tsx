import { CheckSquare } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks" />
      <EmptyState icon={<CheckSquare size={22} />} title="No tasks yet" description="Tasks grouped by due date will show up here." />
    </>
  )
}
