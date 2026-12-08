import { Wrench } from 'lucide-react'
import { useParams } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

// Stub. `tool` is the tool slug from /tools/:tool.
export function ToolPage() {
  const { tool = '' } = useParams()
  return (
    <>
      <PageHeader title={tool} />
      <EmptyState icon={<Wrench size={22} />} title="Tool coming soon" description="This tool is not built yet." />
    </>
  )
}
