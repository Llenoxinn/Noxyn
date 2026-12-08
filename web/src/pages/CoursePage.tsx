import { GraduationCap } from 'lucide-react'
import { useParams } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. `code` is the course code, e.g. "CMSC 141".
export function CoursePage() {
  const { code = '' } = useParams()
  return (
    <>
      <PageHeader title={code} />
      <EmptyState icon={<GraduationCap size={22} />} title="Course page coming soon" description="Tasks, classes, notes and tools for this course will show up here." />
    </>
  )
}
