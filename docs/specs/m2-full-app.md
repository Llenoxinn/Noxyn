# M2 — Full local app, Classroom as a placeholder

## Goal

Every screen of Noxyn works for real on the owner's laptop. Tasks, the class schedule and notes are saved through the local .NET API into SQLite. Google Classroom is **not** connected: its screen shows clearly labeled sample data and a "Connect later" card. Nothing in M2 talks to any service outside `localhost`.

## Design direction

Apple-like minimal: system-feeling, soft surfaces, generous spacing, quiet color, one accent, crisp type, light and dark. UI agents load and apply these skills before writing UI: `apple-design`, `minimalist-ui`, `frontend-design:frontend-design`, `impeccable`, `no-ai-design-slop`, `craft`, `better-ui`, `better-typography`, `better-colors`, `better-accessibility`, `emil-design-eng`, `responsive-design`. Where they conflict, the Apple-like minimal direction wins, then accessibility.

- **Type:** the system font stack (`-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`) and a mono for codes, times and code blocks. No web-font download.
- **Tokens:** every color, radius, space, shadow and duration is a CSS custom property. Colours come from the five palettes in `web/src/design/themes.ts` and are written onto `<html>`; `web/src/styles/tokens.css` keeps spacing, radii, motion and the older token names as aliases. Theme follows the system and can be overridden in Settings.
- **Course colors:** each of the 7 courses has one muted color token, used as a small dot or bar and never as a large fill.
- **Motion:** short (120–240 ms) and purposeful, and respects `prefers-reduced-motion`.
- **Layout:** a top bar with the words Today, Tasks, Calendar, Study and Dojo and section tabs under it on wide screens, and a bottom tab bar with icons at 760 px and under. A walk above the bar counts down to the next class. No horizontal scroll at 360 px.
- **Accessibility:** every interactive element is keyboard reachable with a visible focus ring, dialogs trap focus and close on Esc, and contrast meets WCAG AA.

## API contract (local only, `http://localhost:5180`, proxied at `/api`)

Dates are ISO 8601 strings in UTC; the UI shows them in Asia/Manila (P6). IDs are integers.

| Method + path | Body / query | Returns |
|---|---|---|
| `GET /api/courses` | | `Course[]` (see M1) |
| `GET /api/tasks` | `?courseCode=&status=open\|done\|all&from=&to=` (default `status=all`) | `TaskItem[]` sorted by `dueAt`, nulls last |
| `POST /api/tasks` | `TaskInput` | `201` + `TaskItem` |
| `PUT /api/tasks/{id}` | `TaskInput` | `TaskItem` / `404` |
| `PATCH /api/tasks/{id}/complete` | `{ "completed": bool }` | `TaskItem` / `404` |
| `DELETE /api/tasks/{id}` | | `204` / `404` |
| `GET /api/schedule` | | `ScheduleSlot[]` sorted by day, then start |
| `POST /api/schedule` · `PUT /api/schedule/{id}` · `DELETE /api/schedule/{id}` | `ScheduleSlotInput` | as for tasks |
| `GET /api/notes` | `?courseCode=&q=` (`q` searches title and body, case-insensitive) | `NoteSummary[]` sorted by `updatedAt` desc |
| `GET /api/notes/{id}` | | `Note` / `404` |
| `POST /api/notes` · `PUT /api/notes/{id}` · `DELETE /api/notes/{id}` | `NoteInput` | as for tasks |
| `GET /api/classroom/status` | | `{ "connected": false, "mode": "sample" }` |
| `GET /api/classroom/coursework` | | `ClassroomItem[]`: sample data, never saved as tasks |
| `GET /api/classroom/announcements` | | `ClassroomAnnouncement[]`: sample data |
| `GET /api/export` | | One JSON file with courses, tasks, schedule and notes |

Validation errors return `400` with ASP.NET Core `ValidationProblemDetails`. Unknown `courseCode` is a validation error.

```ts
type TaskType = 'assignment' | 'exam' | 'quiz' | 'reading' | 'project' | 'other';
type Priority = 'low' | 'normal' | 'high';
interface TaskItem { id: number; title: string; details: string | null; courseCode: string | null;
  type: TaskType; priority: Priority; dueAt: string | null; completedAt: string | null;
  createdAt: string; updatedAt: string; }
interface TaskInput { title: string; details?: string | null; courseCode?: string | null;
  type: TaskType; priority: Priority; dueAt?: string | null; }            // title 1–200 chars
interface ScheduleSlot { id: number; courseCode: string; dayOfWeek: 0|1|2|3|4|5|6; // 0 = Sunday
  startTime: string; endTime: string; room: string | null; kind: 'lecture' | 'lab' | 'other'; } // "HH:mm", end > start
type ScheduleSlotInput = Omit<ScheduleSlot, 'id'>;
interface NoteSummary { id: number; courseCode: string; title: string; tags: string[]; updatedAt: string; excerpt: string; } // excerpt ≤ 160 chars of plain text
interface Note extends Omit<NoteSummary, 'excerpt'> { body: string; createdAt: string; }   // body is Markdown
interface NoteInput { courseCode: string; title: string; body: string; tags: string[]; }   // title 1–200
interface ClassroomItem { id: string; courseCode: string; title: string; dueAt: string | null; state: 'assigned' | 'turned_in' | 'graded'; sample: true; }
interface ClassroomAnnouncement { id: string; courseCode: string; text: string; postedAt: string; sample: true; }
```

The sample Classroom data comes from a `SampleClassroomSource` class behind an `IClassroomSource` interface. M0 later adds a `GoogleClassroomSource` with no change to the endpoints.

## Screens (routes)

1. **Shell:** the top bar (logo that opens the menu drawer with Make a poster, Files, Settings and Apps; the five words; sound; search; New task), section tabs (Tasks: Mine, Classroom. Study: Notes, Files, Review, Focus. Dojo: Practice, Career), and messages printed as a slip from under the bar. The New task button and the `N` shortcut open the task sheet anywhere; `g` then a letter goes to a page.
2. **Today `/`:** the date, then Overdue, Due today and Next 7 days, today's classes from the schedule, recent notes, and open tasks per course. Every section has an empty state.
3. **Tasks `/tasks`:** grouped as Overdue, Today, This week, Later and No date, with filters for course, status and type. Create and edit in a sheet. Complete with a checkbox and an undo toast. Delete with confirm.
4. **Calendar `/calendar`:** day, week and month views, weeks starting Monday. Day and week show classes as blocks, planned blocks, and due tasks above the grid; finished tasks stay on their day, struck through. Tasks without a time wait in an inbox. Plan one by dragging it onto the grid (on touch, by its grip) or with "Fit it in", which takes the next free gap ending by its due time (a late or undated task takes the next gap). A planned block moves and resizes by drag or with the arrow keys, never over a class or another block, and never changes the due time. Below the calendar, a day list shows the chosen day's classes, tasks and workload meter.
5. **Notes `/notes`, `/notes/:id`:** filter by course and search. The editor has Edit and Preview views (side by side on wide screens) and saves with Ctrl+S plus a visible saved state. Markdown supports GFM, KaTeX math (`$…$`, `$$…$$`), Mermaid code blocks (lazy-loaded) and highlighted code. **Review mode** blurs `||spoiler||` text until clicked, for self-testing.
6. **Course `/courses/:code`:** header (code, title, type, units), open tasks, schedule slots, notes, and the course's tools.
7. **Tools** (on their course page, also at `/tools/:tool`):
   - CMSC 141: DFA simulator. Define states, alphabet, transitions, start and accept states, then step through an input string, with a Mermaid diagram of the automaton.
   - CMSC 133: base converter. Converts between binary, octal, decimal and hex, with two's complement at 8, 16 and 32 bits and the steps shown.
   - CMSC 127: SQL playground. sql.js (SQLite in the browser, lazy-loaded) with a sample schema; run queries and see a results table.
   - CMSC 106: citation helper. A form for an APA 7 reference (journal article, book, website) with a copy button.
8. **Classroom `/classroom`:** a "Not connected — set up later" card explaining what connecting will do and that it is read-only, then the sample coursework and announcements, each clearly badged **Sample**.
9. **Apps `/apps`:** a launcher for the owner's other projects, each a card with name, one-line description, an "Open" button (live URL, new tab, `rel="noopener"`) and a GitHub link. The data lives in one typed file, `web/src/data/apps.ts`, so adding an app is one edit. Sidebar item "Apps". Initial entries:
   - **BELaude**: "Plan your path to Latin honors at UP: the semester GWA you need." Live at https://belaude.vercel.app, repo https://github.com/Llenoxinn/BELaude.
   - **Sylvi** (local folder `ricus`): "Lay out and print true-size ID photo packages." No live URL yet, so the card shows "Not deployed" and offers only the repo link, https://github.com/Llenoxinn/sylvi.
10. **Settings `/settings`:** weekly class schedule editor, theme (System, Green, Dark, Midnight, Rose, Paper, plus a custom accent; stored in `localStorage` as a per-device preference. System is Green when Windows is light and Dark when it is dark, and is the default), and Export data (downloads `/api/export`).

    Redesign: the sections are appearance, sound, semester, courses, schedule, habits, dojo, about and data. Courses offers only a mark and a colour (codes and titles are fixed); a colour too weak for a theme is darkened or lightened until it reads. The semester has an optional name. Sounds are off until switched on, with switches for actions, keyboard click (never records which key) and focus bell, and a volume. Habits: open with Today, Calendar or Tasks, and whether a change to a repeating task asks, changes only that one, or that one and later. Sound and habit choices are per device (`localStorage`). Data shows the daily backup and its folder, export and restore.

## Libraries (P9)

- `react-router` handles multiple screens with real URLs.
- `@tanstack/react-query` caches API data and refreshes every screen after a change, so no hand-written cache code is needed.
- `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex` and `katex`: Markdown with math, needed for CMSC 141 and MATH 10 notes.
- `rehype-highlight`: code blocks for SQL, assembly and C.
- `mermaid` (lazy-loaded): automata and ER diagrams.
- `sql.js` (lazy-loaded): the CMSC 127 playground.
- `lucide-react`: one consistent icon set.
- `date-fns` and `date-fns-tz`: Manila-time grouping and calendar math.
- No UI kit: components are hand-built on the tokens, so the owner can read them.

## Expected behaviors (checkable)

1. Every endpoint above has at least one xUnit test, including a 404 and a 400 case for tasks, and `dotnet test` passes.
2. A task due at 23:59 Manila time appears under "Today" on that Manila date (UI test), and the API stores it as 15:59 UTC (API test).
3. Creating, completing, editing and deleting a task updates Today, Tasks, Calendar and the course page without a reload.
4. A note with `$x^2$`, a Mermaid block and an SQL code block renders all three. Review mode hides `||text||` until clicked.
5. The DFA simulator accepts `0101` and rejects `011` for the sample machine "binary strings ending in 01". The base converter shows `-5` in 8-bit two's complement as `11111011`. These are unit tests.
6. The Classroom screen makes no request outside `localhost`, and every sample item shows the Sample badge.
7. All checks pass: `dotnet test`, `dotnet format --verify-no-changes`, `npm run lint`, `npm test`, `npm run build`.
8. At 360 px wide every screen works with no horizontal scroll, and keyboard-only use reaches every control.

## Out of scope

Real Google Classroom or Calendar access (M0, deferred by the owner), UVEC, notifications, sync between devices, deployment.

## Work split

- [x] **B — API:** M1 API plus everything in the API contract, with tests (`feat/api`).
- [x] **C — Web skeleton:** M1 web (`feat/web-skeleton`).
- [x] **D — Design system + shell:** tokens, base components (Button, Input, Select, Checkbox, Sheet/Dialog, Toast, Badge, EmptyState, Card), the router with every route as a stub, the typed API client plus query hooks for the whole contract, and the theme. Branches from C (`feat/ui-shell`).
- [x] **E — Today + Tasks + task sheet** (`feat/ui-tasks`, from D).
- [x] **F — Calendar + Settings schedule editor** (`feat/ui-calendar`, from D).
- [x] **G — Notes + Markdown + review mode** (`feat/ui-notes`, from D).
- [x] **H — Course pages + 4 tools + Classroom placeholder + Apps launcher** (`feat/ui-courses-tools`, from D).
- [x] Integration: merged B, C, D, then E–H; all checks pass; polish pass (code splitting, lint, test stability, browser QA).
- [ ] Independent review (W5) and owner walkthrough.

## Adopted from research (`docs/research/inspiration.md`)

Numbers refer to the research file's "Patterns to adopt now" table.

- **#1 Natural-language quick-add** (E). One input, e.g. `DFA set fri 5pm #cmsc141 !high`. `chrono-node` parses the date and the hint is read as Manila time. `#code` matches a course code with spaces and case ignored, and `!low|!high` sets priority. Parsed chips show live, and an "More options" toggle opens the full fields. Library: `chrono-node`, the de-facto natural-language date parser.
- **#2 Search** (D owns the component, E wires the commands). `Ctrl+K` / `Cmd+K` finds any page, course, task or note, and runs any registered command, such as creating a task. `N` still opens quick-add.
- **#3 Today sections** (E): Overdue, Due today, This evening (due at 18:00 or later Manila time), Next 7 days, Unscheduled (no due date). Each is capped at 5 rows with "Show N more".
- **#4 Overdue triage** (E): one quiet bar, "N overdue · Reschedule all to [Today|Tomorrow|Pick date]", with per-row Done, Tomorrow and Drop (delete with Undo). No red walls.
- **#5 Next class card** (E on Today, H on the course page): "CMSC 141 in 42 min · Room" from the schedule, or "No more classes today".
- **#6 Workload meter** (F): in the day list below the calendar, the chosen day's load from open tasks due plus class hours, always with a text label and never color alone.
- **#8 Flashcards** (G): `Q:` / `A:` line pairs in a note become cards, with a "Practice" button on the note and the course page. Session-only (shuffle, Again/Got it, a score at the end); nothing is persisted in M2.
- **#10 Course hub** (H): the course page as specified, plus the next-class card and tool shortcuts.
- **#11 Shortcuts** (D): `g t` Today, `g k` Tasks, `g c` Calendar, `g n` Notes, `?` opens a shortcuts sheet. Shortcuts never fire while typing in a field.
- **#12 Pin as task** (H): each sample Classroom item has "Add as task", which creates a normal manual task through `POST /api/tasks`.

#7 timeline with drag-from-inbox was deferred in M2 and is now the calendar's day and week views (screen 4).

Deferred, needing API changes or being large: #9 note backlinks, persisted spaced repetition, and the recent-first ordering on Apps.
