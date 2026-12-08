import { NotebookText } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. Replace the body.
export function NotePage() {
  return (
    <>
      <PageHeader title="Note" />
      <EmptyState icon={<NotebookText size={22} />} title="Note editor coming soon" description="The Markdown editor will open here." />
    </>
  )
}
