import './shell.css'
import { Suspense, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Menu, Plus } from 'lucide-react'
import { useSemesterCourses } from '../api/hooks'
import { Sheet, Skeleton } from '../components/ui'
import { ShortcutsSheet } from './ShortcutsSheet'
import { TaskSheet } from '../components/TaskSheet'
import { CommandPalette } from './CommandPalette'
import { CommandsProvider } from './commands'
import { useRegisterCommands } from './commandsRegistry'
import type { Command } from './commandsRegistry'
import { NAV_ITEMS } from './nav'
import { ShellContext } from './ShellContext'
import type { ShellActions } from './ShellContext'
import { SidebarNav } from './SidebarNav'
import { useHotkeys } from './useHotkeys'
import { useLauncherCommands } from '../data/launcherCommands'
import { useNoteCommands } from '../features/notes/useNoteCommands'
import { FocusPill } from '../features/focus/FocusPill'
import { FocusTimerProvider } from '../features/focus/FocusTimerProvider'
import { useFocusCommands } from '../features/focus/useFocusCommands'
import { THEMES, saveTheme } from '../lib/theme'

export function Shell() {
  return (
    <CommandsProvider>
      <FocusTimerProvider>
        <ShellInner />
      </FocusTimerProvider>
    </CommandsProvider>
  )
}

const TAB_ITEMS = NAV_ITEMS.slice(0, 4) // Today, Tasks, Calendar, Notes; the rest live under "More"

function ShellInner() {
  const navigate = useNavigate()
  const location = useLocation()
  const courses = useSemesterCourses()
  const [taskSheetOpen, setTaskSheetOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const actions = useMemo<ShellActions>(
    () => ({
      openTaskSheet: () => setTaskSheetOpen(true),
      openCommandPalette: () => setPaletteOpen(true),
      openShortcuts: () => setShortcutsOpen(true),
    }),
    [],
  )

  useHotkeys({
    onNewTask: actions.openTaskSheet,
    onPalette: actions.openCommandPalette,
    onShortcuts: actions.openShortcuts,
    onNavigate: (path) => navigate(path),
  })

  const seeded = useMemo<Command[]>(() => {
    const list: Command[] = [
      { id: 'new-task', label: 'New task', group: 'Create', keywords: ['add', 'todo'], run: actions.openTaskSheet },
      { id: 'shortcuts', label: 'Keyboard shortcuts', group: 'Help', keywords: ['keys', 'help'], run: actions.openShortcuts },
      ...NAV_ITEMS.map((item) => ({
        id: `go-${item.to}`,
        label: `Go to ${item.label}`,
        group: 'Go to',
        run: () => navigate(item.to),
      })),
      { id: 'go-settings', label: 'Go to Settings', group: 'Go to', keywords: ['theme', 'export', 'schedule'], run: () => navigate('/settings') },
      ...THEMES.map((t) => ({
        id: `theme-${t.id}`,
        label: `Theme: ${t.label}`,
        group: 'Appearance',
        keywords: ['theme', 'color', 'mode', t.hint],
        run: () => saveTheme(t.id),
      })),
    ]
    for (const course of Array.isArray(courses.data) ? courses.data : []) {
      list.push({
        id: `course-${course.code}`,
        label: `Go to ${course.code}`,
        group: 'Courses',
        keywords: [course.title],
        run: () => navigate(`/courses/${encodeURIComponent(course.code)}`),
      })
    }
    return list
  }, [actions, courses.data, navigate])
  useRegisterCommands(seeded)
  useLauncherCommands()
  useNoteCommands()
  useFocusCommands()

  return (
    <ShellContext.Provider value={actions}>
      <div className="shell">
        <a href="#main" className="skip-link">Skip to content</a>
        <aside className="shell__sidebar">
          <div className="shell__brand">Noxyn</div>
          <SidebarNav onNewTask={actions.openTaskSheet} />
        </aside>

        <FocusPill />
        <main className="shell__main" id="main">
          <div className="shell__content">
            <Suspense fallback={<PageSkeleton />}>
              <div key={location.pathname} className="page-enter">
                <Outlet />
              </div>
            </Suspense>
          </div>
        </main>

        <nav className="tabbar" aria-label="Primary">
          {TAB_ITEMS.slice(0, 2).map((item) => (
            <TabLink key={item.to} item={item} />
          ))}
          <button type="button" className="tabbar__add" aria-label="New task" onClick={actions.openTaskSheet}>
            <Plus size={22} aria-hidden="true" />
          </button>
          {TAB_ITEMS.slice(2).map((item) => (
            <TabLink key={item.to} item={item} />
          ))}
          <button type="button" className="tabbar__item" onClick={() => setMenuOpen(true)}>
            <Menu size={20} aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>

      <TaskSheet open={taskSheetOpen} onClose={() => setTaskSheetOpen(false)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <ShortcutsSheet open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <SidebarNav onNavigate={() => setMenuOpen(false)} onNewTask={() => { setMenuOpen(false); actions.openTaskSheet() }} />
      </Sheet>
    </ShellContext.Provider>
  )
}

/** Shown while a page chunk downloads: title and a few rows, no spinner. */
function PageSkeleton() {
  return (
    <div className="page-skeleton" role="status" aria-label="Loading page">
      <Skeleton width="30%" height="2rem" />
      <Skeleton width="55%" height="1rem" />
      <Skeleton height="6rem" />
      <Skeleton height="6rem" />
    </div>
  )
}

function TabLink({ item }: { item: (typeof NAV_ITEMS)[number] }) {
  const Icon = item.icon
  return (
    <NavLink to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'tabbar__item is-active' : 'tabbar__item')}>
      <Icon size={20} aria-hidden="true" />
      <span>{item.label}</span>
    </NavLink>
  )
}
