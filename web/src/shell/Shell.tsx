import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import './shortcuts.css'
import { TaskSheet } from '../components/TaskSheet'
import { useLauncherCommands } from '../data/launcherCommands'
import { FocusPill } from '../features/focus/FocusPill'
import { FocusTimerProvider } from '../features/focus/FocusTimerProvider'
import { useFocusCommands } from '../features/focus/useFocusCommands'
import { useNoteCommands } from '../features/notes/useNoteCommands'
import { useCourseLooks } from '../features/settings/useCourseLooks'
import { Sound } from '../lib/sound'
import { THEMES, saveTheme } from '../lib/theme'
import { Loading } from '../nx/icons'
import { Asleep } from './Asleep'
import { Bar, SectionTabs } from './Bar'
import { CommandsProvider } from './commands'
import { useRegisterCommands } from './commandsRegistry'
import type { Command } from './commandsRegistry'
import { Menu } from './Menu'
import { routeOf } from './nav'
import { PageGuard } from './PageGuard'
import { Search } from './Search'
import { ShellContext } from './ShellContext'
import type { ShellActions } from './ShellContext'
import { ShortcutsSheet } from './ShortcutsSheet'
import { useHotkeys } from './useHotkeys'
import { usePageTransition } from './usePageTransition'
import { WalkBand } from './WalkBand'

export function Shell() {
  return (
    <CommandsProvider>
      <FocusTimerProvider>
        <ShellInner />
      </FocusTimerProvider>
    </CommandsProvider>
  )
}

function ShellInner() {
  const navigate = useNavigate()
  const { pathname, page } = usePageTransition()
  const { route, place } = routeOf(pathname)
  useCourseLooks()
  const [taskSheetOpen, setTaskSheetOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const actions = useMemo<ShellActions>(
    () => ({
      openTaskSheet: () => setTaskSheetOpen(true),
      openSearch: () => setSearchOpen(true),
      openShortcuts: () => setShortcutsOpen(true),
    }),
    [],
  )
  const closeSearch = useCallback(() => setSearchOpen(false), [])

  useHotkeys({
    onNewTask: actions.openTaskSheet,
    onSearch: actions.openSearch,
    onShortcuts: actions.openShortcuts,
    onEscape: () => {
      if (!menuOpen) return
      setMenuOpen(false)
      document.querySelector<HTMLElement>('.logo')?.focus()
    },
    onNavigate: (path) => navigate(path),
  })

  // Places and courses are listed by the search itself; these are the things only a command can do.
  const seeded = useMemo<Command[]>(
    () => [
      { id: 'new-task', label: 'New task', group: 'Create', keywords: ['add', 'todo'], run: actions.openTaskSheet },
      { id: 'shortcuts', label: 'Keyboard shortcuts', group: 'Help', keywords: ['keys', 'help'], run: actions.openShortcuts },
      { id: 'go-classroom', label: 'Go to Classroom', group: 'Go to', run: () => navigate('/classroom') },
      ...THEMES.map((t) => ({
        id: `theme-${t.id}`,
        label: `Theme: ${t.label}`,
        group: 'Appearance',
        keywords: ['theme', 'color', 'mode', t.hint],
        run: () => saveTheme(t.id),
      })),
    ],
    [actions, navigate],
  )
  useRegisterCommands(seeded)
  useLauncherCommands()
  useNoteCommands()
  useFocusCommands()

  // A click anywhere but the menu and its button closes it; so does picking one of its links.
  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element
      if (!target.closest('#menu,[aria-controls=menu]') || target.closest('#menu a')) setMenuOpen(false)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [menuOpen])

  // Each new page starts at the top, with a tap.
  const last = useRef(pathname)
  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    Sound.play('tap')
    document.documentElement.scrollTop = 0
  }, [pathname])

  return (
    <ShellContext.Provider value={actions}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <WalkBand />
      <Bar
        place={place}
        menuOpen={menuOpen}
        onMenu={() => {
          setMenuOpen((open) => !open)
          Sound.play('flip')
        }}
        onSearch={actions.openSearch}
        onNewTask={actions.openTaskSheet}
      />
      <div id="menu" hidden={!menuOpen}>
        {menuOpen && <Menu />}
      </div>
      <SectionTabs place={place} route={route} />
      <FocusPill />
      <main id="main" tabIndex={-1}>
        <div id="app" data-r={route}>
          <Asleep>
            <Suspense fallback={<Loading />}>
              <div key={pathname}>
                <PageGuard>{page}</PageGuard>
              </div>
            </Suspense>
          </Asleep>
        </div>
      </main>

      <Search open={searchOpen} onClose={closeSearch} />
      <TaskSheet open={taskSheetOpen} onClose={() => setTaskSheetOpen(false)} />
      <ShortcutsSheet open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </ShellContext.Provider>
  )
}
