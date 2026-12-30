import type { TabId } from '../nx/icons'

/** The five words in the bar. */
export const NAV: { id: TabId; label: string; to: string }[] = [
  { id: 'today', label: 'Today', to: '/' },
  { id: 'tasks', label: 'Tasks', to: '/tasks' },
  { id: 'calendar', label: 'Calendar', to: '/calendar' },
  { id: 'study', label: 'Study', to: '/notes' },
  { id: 'dojo', label: 'Dojo', to: '/dojo' },
]

export interface SubTab {
  /** The prototype's route name. */
  id: string
  label: string
  to: string
}

/** The section tabs under the bar, by place. */
export const SUB: Partial<Record<TabId, SubTab[]>> = {
  tasks: [
    { id: 'tasks', label: 'Mine', to: '/tasks' },
    { id: 'classroom', label: 'Classroom', to: '/classroom' },
  ],
  study: [
    { id: 'study', label: 'Notes', to: '/notes' },
    { id: 'files', label: 'Files', to: '/files' },
    { id: 'review', label: 'Review', to: '/review' },
    { id: 'focus', label: 'Focus', to: '/focus' },
    { id: 'exam', label: 'Exam', to: '/exam' },
  ],
  dojo: [
    { id: 'dojo', label: 'Practice', to: '/dojo' },
    { id: 'career', label: 'Career', to: '/dojo/career' },
  ],
}

const PLACE: Record<string, TabId> = {
  today: 'today', tasks: 'tasks', calendar: 'calendar', study: 'study', dojo: 'dojo',
  review: 'study', focus: 'study', files: 'study', career: 'dojo', classroom: 'tasks', course: 'today',
  exam: 'study', weekly: 'today',
}

/** The prototype's route name for one of the app's paths, and the word in the bar it belongs to. */
export function routeOf(pathname: string): { route: string; place: TabId | undefined } {
  const [first = '', second = ''] = pathname.split('/').filter(Boolean)
  const names: Record<string, string> = { '': 'today', notes: 'study', courses: 'course', tools: 'tool', dev: second }
  const route = first === 'dojo' && second === 'career' ? 'career' : (names[first] ?? first)
  return { route, place: PLACE[route] }
}
