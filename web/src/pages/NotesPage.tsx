import { NotebookText } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function NotesPage() {
  return (
    <>
      <PageHeader title="Notes" />
      <EmptyState icon={<NotebookText size={22} />} title="No notes yet" description="Your reviewer notes will show up here." />
    </>
  )
}
