import { useMemo } from 'react'
import { NavLink, useNavigate } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { CareerTab } from '../features/dojo/CareerTab'
import { DojoTodayCard } from '../features/dojo/DojoTodayCard'
import { CatalogBrowser, DeadLinkList, DojoProgress, TechniqueIndex } from '../features/dojo/DojoProgress'
import '../features/dojo/dojo.css'
import { useRegisterCommands } from '../shell/commandsRegistry'

/** /dojo (daily practice) and /dojo/career. Noxyn recommends and links out; it never hosts or checks challenges. */
export function DojoPage({ tab }: { tab: 'practice' | 'career' }) {
  const navigate = useNavigate()
  const commands = useMemo(
    () => [
      { id: 'dojo.career', label: 'Dojo: career', group: 'Go to', keywords: ['cert', 'certification', 'resume', 'course'], run: () => navigate('/dojo/career') },
    ],
    [navigate],
  )
  useRegisterCommands(commands)
  const tabClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'dojo-tab is-active' : 'dojo-tab')

  return (
    <>
      <PageHeader title="Dojo" subtitle="Daily CTF practice, writeups and career goals" />
      <nav className="dojo-tabs" aria-label="Dojo sections">
        <NavLink to="/dojo" end className={tabClass}>Practice</NavLink>
        <NavLink to="/dojo/career" className={tabClass}>Career</NavLink>
      </nav>
      {tab === 'career' ? (
        <CareerTab />
      ) : (
        <div className="dojo-stack">
          <DojoTodayCard />
          <DojoProgress />
          <TechniqueIndex />
          <DeadLinkList />
          <CatalogBrowser />
        </div>
      )}
    </>
  )
}
