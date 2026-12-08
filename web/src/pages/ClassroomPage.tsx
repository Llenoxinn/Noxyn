import { GraduationCap } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function ClassroomPage() {
  return (
    <>
      <PageHeader title="Classroom" />
      <EmptyState icon={<GraduationCap size={22} />} title="Classroom is not connected" description="Sample coursework and announcements will show up here." />
    </>
  )
}
