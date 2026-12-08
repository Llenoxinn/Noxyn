import { Settings } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <EmptyState icon={<Settings size={22} />} title="Settings coming soon" description="Schedule, theme and data export will live here." />
    </>
  )
}
