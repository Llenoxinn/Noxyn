import { AppWindow, CalendarDays, CheckSquare, GraduationCap, Layers, NotebookText, Sun, Swords, Timer } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', icon: Sun, end: true },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/notes', label: 'Notes', icon: NotebookText },
  { to: '/review', label: 'Review', icon: Layers },
  { to: '/dojo', label: 'Dojo', icon: Swords },
  { to: '/classroom', label: 'Classroom', icon: GraduationCap },
  { to: '/apps', label: 'Apps', icon: AppWindow },
  { to: '/focus', label: 'Focus', icon: Timer },
]
