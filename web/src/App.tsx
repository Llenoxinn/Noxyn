import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { Shell } from './shell/Shell'

// Every page is its own chunk, so the first paint only downloads the shell.
const TodayPage = lazy(() => import('./pages/TodayPage').then((m) => ({ default: m.TodayPage })))
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })))
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const NotesPage = lazy(() => import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })))
const NotePage = lazy(() => import('./pages/NotePage').then((m) => ({ default: m.NotePage })))
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })))
const ClassroomPage = lazy(() => import('./pages/ClassroomPage').then((m) => ({ default: m.ClassroomPage })))
const AppsPage = lazy(() => import('./pages/AppsPage').then((m) => ({ default: m.AppsPage })))
const CoursePage = lazy(() => import('./pages/CoursePage').then((m) => ({ default: m.CoursePage })))
const ToolPage = lazy(() => import('./pages/ToolPage').then((m) => ({ default: m.ToolPage })))
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })))
const DojoPage = lazy(() => import('./pages/DojoPage').then((m) => ({ default: m.DojoPage })))
const CareerPage = lazy(() => import('./pages/CareerPage').then((m) => ({ default: m.CareerPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const FilesPage = lazy(() => import('./pages/FilesPage').then((m) => ({ default: m.FilesPage })))
const PosterPage = lazy(() => import('./pages/PosterPage').then((m) => ({ default: m.PosterPage })))
const ExamPage = lazy(() => import('./pages/ExamPage').then((m) => ({ default: m.ExamPage })))
const WeeklyPage = lazy(() => import('./pages/WeeklyPage').then((m) => ({ default: m.WeeklyPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
// Development only: the design system page to compare with the prototype. Left out of production builds.
const SystemPage = import.meta.env.DEV ? lazy(() => import('./dev/SystemPage').then((m) => ({ default: m.SystemPage }))) : null
const CodePage = import.meta.env.DEV ? lazy(() => import('./dev/CodePage').then((m) => ({ default: m.CodePage }))) : null

const StatesPage = import.meta.env.DEV ? lazy(() => import('./dev/StatesPage').then((m) => ({ default: m.StatesPage }))) : null

/** Route table. Needs a Router, QueryClientProvider and ToastProvider above it (see main.tsx). The Shell shows a skeleton while a page chunk loads. */
export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<TodayPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="notes" element={<NotesPage />} />
        <Route path="notes/:id" element={<NotePage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="files" element={<FilesPage />} />
        <Route path="files/:course" element={<FilesPage />} />
        <Route path="files/:course/:id" element={<FilesPage />} />
        <Route path="focus" element={<FocusPage />} />
        <Route path="dojo" element={<DojoPage />} />
        <Route path="dojo/career" element={<CareerPage />} />
        <Route path="classroom" element={<ClassroomPage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="courses/:code" element={<CoursePage />} />
        <Route path="tools/:tool" element={<ToolPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="poster" element={<PosterPage />} />
        <Route path="exam" element={<ExamPage />} />
        <Route path="weekly" element={<WeeklyPage />} />
        {SystemPage && <Route path="dev/system" element={<SystemPage />} />}
        {StatesPage && <Route path="dev/states" element={<StatesPage />} />}
        {CodePage && <Route path="dev/code" element={<CodePage />} />}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
