import { CalendarDays } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" />
      <EmptyState icon={<CalendarDays size={22} />} title="Calendar coming soon" description="Your classes and due dates will show up here." />
    </>
  )
}
