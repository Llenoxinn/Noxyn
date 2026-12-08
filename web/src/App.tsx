import { Route, Routes } from 'react-router'
import { AppsPage } from './pages/AppsPage'
import { CalendarPage } from './pages/CalendarPage'
import { ClassroomPage } from './pages/ClassroomPage'
import { CoursePage } from './pages/CoursePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotePage } from './pages/NotePage'
import { NotesPage } from './pages/NotesPage'
import { SettingsPage } from './pages/SettingsPage'
import { TasksPage } from './pages/TasksPage'
import { TodayPage } from './pages/TodayPage'
import { ToolPage } from './pages/ToolPage'
import { Shell } from './shell/Shell'

/** Route table. Needs a Router, QueryClientProvider and ToastProvider above it (see main.tsx). */
export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<TodayPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="notes" element={<NotesPage />} />
        <Route path="notes/:id" element={<NotePage />} />
        <Route path="classroom" element={<ClassroomPage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="courses/:code" element={<CoursePage />} />
        <Route path="tools/:tool" element={<ToolPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
