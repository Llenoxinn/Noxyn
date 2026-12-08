import { AppWindow } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function AppsPage() {
  return (
    <>
      <PageHeader title="Apps" />
      <EmptyState icon={<AppWindow size={22} />} title="No apps yet" description="Course tools will be listed here." />
    </>
  )
}
