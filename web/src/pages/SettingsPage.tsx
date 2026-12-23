import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { exportUrl, useSemester, useSemesterCourses } from '../api/hooks'
import { DojoSettingsSection } from '../features/dojo/DojoSettingsSection'
import { AboutSection } from '../features/settings/AboutSection'
import { AppearanceSection } from '../features/settings/AppearanceSection'
import { CoursesSection } from '../features/settings/CoursesSection'
import { DataSection } from '../features/settings/DataSection'
import { semesterSpan } from '../features/settings/format'
import { HabitsSection } from '../features/settings/HabitsSection'
import { ScheduleEditor } from '../features/settings/ScheduleEditor'
import { SemesterPanel } from '../features/settings/SemesterPanel'
import { SoundSection } from '../features/settings/SoundSection'
import '../features/settings/settings.css'
import { calm } from '../lib/calm'
import { Sound, soundVersion, subscribeSound } from '../lib/sound'
import { SecHead } from '../nx/SecHead'
import { useRegisterCommands } from '../shell/commandsRegistry'
import { useNow } from '../shell/useNow'

const PLACES = ['appearance', 'sound', 'semester', 'courses', 'schedule', 'habits', 'dojo', 'about', 'data'] as const
type Place = (typeof PLACES)[number]

/** Where a section has to sit under the bar. */
const under = () => (window.innerWidth < 761 ? 116 : 76)

function goTo(place: string, behavior: ScrollBehavior) {
  const section = document.getElementById(`set-${place}`)
  if (section) window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - under(), behavior })
}

export function SettingsPage() {
  const semester = useSemester()
  const courses = useSemesterCourses()
  const now = useNow()
  useSyncExternalStore(subscribeSound, soundVersion)
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [addOpen, setAddOpen] = useState(() => params.get('addClass') !== null)
  const [at, setAt] = useState<Place>('appearance')
  const nav = useRef<HTMLElement>(null)

  // The palette command on other pages links here with ?addClass=1.
  useEffect(() => {
    if (params.get('addClass')) setParams({}, { replace: true })
  }, [params, setParams])

  // "/settings#dojo" (the Dojo card links to it) opens on that section.
  const loaded = !semester.isPending && !courses.isPending
  useEffect(() => {
    if (hash && loaded) goTo(hash.slice(1), 'auto')
  }, [hash, loaded])

  // The menu follows the scroll.
  useEffect(() => {
    const onScroll = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = PLACES.filter((k) => (document.getElementById(`set-${k}`)?.getBoundingClientRect().top ?? Infinity) < 190)
      setAt(end ? 'data' : (passed.at(-1) ?? 'appearance'))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // On the phone the menu is one row: keep the current word in view.
  useEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>('[aria-current]')
    if (current && window.innerWidth < 761) nav.current!.scrollLeft = current.offsetLeft - 16
  }, [at])

  const commands = useMemo(
    () => [
      { id: 'schedule.add', label: 'Add class to schedule', group: 'Create', keywords: ['timetable', 'lecture', 'lab'], run: () => setAddOpen(true) },
      { id: 'data.export', label: 'Export data', group: 'Settings', keywords: ['download', 'backup', 'json'], run: () => window.location.assign(exportUrl) },
    ],
    [],
  )
  useRegisterCommands(commands)

  const span = semesterSpan(semester.data, now)
  const count = Array.isArray(courses.data) ? courses.data.length : 0
  const notes: Record<Place, string> = {
    appearance: 'saves as you click',
    sound: Sound.on ? 'on' : 'off',
    semester: !span ? '' : span.week >= 1 && span.week <= span.total ? `week ${span.week} of ${span.total}` : `${span.total} weeks`,
    courses: count ? `${count} this semester` : '',
    schedule: 'repeats weekly inside the semester',
    habits: '',
    dojo: 'daily practice',
    about: '',
    data: 'stays on this computer',
  }
  const bodies: Record<Place, ReactNode> = {
    appearance: <AppearanceSection />,
    sound: <SoundSection />,
    semester: <SemesterPanel />,
    courses: <CoursesSection />,
    schedule: <ScheduleEditor addOpen={addOpen} onAddOpenChange={setAddOpen} />,
    habits: <HabitsSection />,
    dojo: <DojoSettingsSection />,
    about: <AboutSection />,
    data: <DataSection />,
  }

  return (
    <div className="setx">
      <h1 className="sr-only">Settings</h1>
      <nav className="setnav" aria-label="Settings" ref={nav}>
        {PLACES.map((k) => (
          <button
            key={k}
            type="button"
            aria-current={at === k ? 'true' : undefined}
            onClick={() => {
              goTo(k, calm() ? 'auto' : 'smooth')
              Sound.play('tap')
            }}
          >
            {k}/
          </button>
        ))}
      </nav>
      <div className="settings">
        {PLACES.map((k) => (
          <section key={k} id={`set-${k}`} aria-label={`${k}/`}>
            <SecHead name={`${k}/`} note={notes[k]} />
            {bodies[k]}
          </section>
        ))}
      </div>
    </div>
  )
}
