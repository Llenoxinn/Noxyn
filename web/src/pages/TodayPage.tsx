import { Sun } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function TodayPage() {
  return (
    <>
      <PageHeader title="Today" />
      <EmptyState icon={<Sun size={22} />} title="Nothing here yet" description="Due tasks, today's classes and recent notes will show up here." />
    </>
  )
}
