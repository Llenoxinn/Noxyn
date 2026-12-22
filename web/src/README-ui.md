# UI guide (for contributors)

Apple-like minimal: system fonts, soft surfaces, one accent, light and dark. No UI kit.

## Rules

- Style only with tokens from `styles/tokens.css` (`var(--space-4)`, `var(--surface)`...). No raw colours, px radii or durations in components.
- Import UI from `components/ui` (the barrel). Add new shared components there and export them from `index.ts`.
- Course colour: `<CourseDot code="CMSC 141" />` or `courseColor(code)`. Dots and thin bars only, never large fills.
- Dates: store/send UTC ISO, show Manila via `lib/dates.ts`. Never use `new Date().toLocaleString()` for display.
- Every control needs a visible label or `aria-label`; focus ring comes from `base.css`. Motion uses `--duration-*` and respects reduced motion automatically.
- No horizontal scroll at 360px: no fixed widths, use `min-width: 0`, `flex-wrap`, `max-width: 100%`.
- Component CSS: `components/ui/ui.css` (prefix `ui-`). For a page, add a `<Page>.css` next to it and import it from the page file.

## Tokens (`styles/tokens.css`)

Theme is on `<html data-theme="light|dark">`; absent means follow the system. Groups: `--bg --surface --surface-2 --text --text-muted --text-faint --border --accent --accent-soft --danger --success --warning` (each with `-soft` variants for fills), `--space-1..8` (4px grid), `--radius-sm..xl/full`, `--shadow-sm/md/lg`, `--duration-fast/base/slow`, `--ease-out`, `--z-*`, `--text-xs..3xl`, `--font-sans/mono`, and the course colours `--course-arts1 --course-math10 --course-cmsc106 --course-cmsc127 --course-cmsc133 --course-cmsc141 --course-pe2`. If you edit a dark value, edit it in both dark blocks.

## Components (`components/ui`)

| Component | Props / notes |
|---|---|
| `Button` | `variant` primary/secondary/ghost/danger, `size` sm/md/lg, `icon`, `loading`, plus button attrs |
| `IconButton` | `label` (required, aria-label + tooltip), `icon`, `variant`, `size` |
| `Input` `Textarea` `Select` | `label` (required), `hint`, `error`, plus native attrs. Select takes `<option>` children |
| `Checkbox` | `label?` (or `aria-label`), native checkbox attrs; animated tick |
| `Dialog` | `open`, `onClose`, `title`, `description?`, `footer?`, `placement` center/side, `initialFocusRef?`. Traps focus, Esc closes, restores focus. Put `data-autofocus` on the element to focus first |
| `Sheet` | Dialog as a right-hand sheet; bottom sheet under 768px |
| `ToastProvider` / `useToast()` | `toast({ message, action?: {label, onClick}, duration?, tone? })`, printed as one slip under the bar (a new one replaces the old; 3.2 s, or 6 s with an action). Undo pattern: `toast({ message: 'Task completed', action: { label: 'Undo', onClick: () => complete.mutate({ id, completed: false }) } })` |
| `Badge` | `tone` neutral/accent/success/warning/danger |
| `Card` | `padded` (default true) |
| `EmptyState` | `icon?`, `title`, `description?`, `action?` |
| `SegmentedControl` | `options [{value,label}]`, `value`, `onChange`, `label` (a11y name) |
| `Spinner`, `Skeleton` | `Spinner size label?`; `Skeleton width height` |
| `CourseDot`, `courseColor` | course code -> colour dot / CSS colour |

Also: `components/PageHeader` (`title`, `subtitle?`, `actions?` slot; use it first in every page) and `components/TaskSheet` (placeholder; agent E owns it, props `open onClose task?`).

## Data layer (`api/`)

`types.ts` mirrors the spec. `client.ts`: `api<T>(path, {method, body})` throws `ApiError` (`status`, `problem` = ValidationProblemDetails, `fieldErrors` = field to first message). `hooks.ts` (react-query, mutations invalidate the whole resource so every screen refreshes):

- Courses: `useCourses()`
- Tasks: `useTasks(filters)`, `useCreateTask()`, `useUpdateTask()` (`{id, input}`), `useCompleteTask()` (`{id, completed}`), `useDeleteTask()` (id)
- Schedule: `useSchedule()`, `useCreateSlot()`, `useUpdateSlot()`, `useDeleteSlot()`
- Notes: `useNotes({courseCode, q})`, `useNote(id)`, `useCreateNote()`, `useUpdateNote()`, `useDeleteNote()`
- Classroom (sample): `useClassroomStatus()`, `useClassroomCoursework()`, `useClassroomAnnouncements()`
- Export: `exportUrl` for `<a href download>`
- Tests: wrap in `QueryClientProvider client={createQueryClient(false)}` (no retries) and stub `fetch`.

## Dates (`lib/dates.ts`)

`toManila`, `startOfManilaDay`, `manilaDateKey`, `formatManila(value, pattern)`, `toManilaInputValue` / `fromManilaInputValue` (for `datetime-local`), `groupTasksByDue(tasks, now?)` (always returns Overdue, Today, This week, Later, No date; "This week" is the next 7 Manila days; pass open tasks if you do not want done ones under Overdue), `formatManilaLong`.

## Theme (`lib/theme.ts`)

`useTheme()` returns `{ theme, setTheme }` for `system | light | dark | paper | midnight | forest | rose`; stored in `localStorage` (try/catch) and applied to `<html>` with transition suppression. `applyStoredTheme()` runs in `main.tsx`. `THEMES` drives both the Settings swatch picker and the search theme commands.

## Shell, shortcuts and search (`shell/`)

- Routes live in `App.tsx`; `Shell` renders the walk, the bar, the menu drawer, the section tabs (`shell/nav.ts`) and an `<Outlet />`, with the markup of the redesign prototype. Under 760px the five words become the bottom tab bar.
- `useShell()` gives `openTaskSheet()`, `openSearch()`, `openShortcuts()` to any page.
- Shortcuts are handled only in `shell/useHotkeys.ts` (list shown in the `?` sheet is `SHORTCUTS` in the same file; update both). Ctrl/Cmd+K opens search everywhere and Escape closes the menu; plain keys (`N`, `?`, `g` then `t/k/c/n/l/r/f/d` within 900ms) never fire in input/textarea/select/radio/contenteditable or while a dialog is open.
- Register commands from any page or component: `useRegisterCommands(commands)` from `shell/commandsRegistry.ts` (the provider is `shell/commands.tsx`), with `{ id, label, group, keywords?, run }`. They are removed on unmount and listed by search, which already covers places, courses, tasks and notes.

## Page ownership

| File | Owner |
|---|---|
| `pages/TodayPage.tsx`, `pages/TasksPage.tsx`, `components/TaskSheet.tsx` | E |
| `pages/CalendarPage.tsx`, schedule editor in `pages/SettingsPage.tsx` | F |
| `pages/NotesPage.tsx`, `pages/NotePage.tsx` | G |
| `pages/CoursePage.tsx`, `pages/ToolPage.tsx`, `pages/ClassroomPage.tsx`, `pages/AppsPage.tsx` | H |
| `shell/*`, `components/ui/*`, `styles/*`, `api/*`, `lib/*` | D (ask before changing; add, do not rewrite) |

## Shared wiring (after integration)

| Concern | Where it lives |
|---|---|
| Search commands for tools, apps and notes | Registered once in `shell/Shell.tsx` (`useLauncherCommands`, `useNoteCommands`). Pages must not call them again. |
| Next class card | `components/NextClassCard.tsx` (E). Optional `courseCode` filters to one course (used on `CoursePage`). |
| Flashcard practice | `features/notes/PracticeDialog.tsx` (G): `PracticeButton` for one body (session only). Saved progress is on `/review`, which the course page links to. |
| Route code splitting | `App.tsx` lazy-loads every page behind one `Suspense` with a skeleton fallback. |
