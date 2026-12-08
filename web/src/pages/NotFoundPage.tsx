import { Compass } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState icon={<Compass size={22} />} title="There is nothing at this address" action={<Link to="/">Back to Today</Link>} />
    </>
  )
}
