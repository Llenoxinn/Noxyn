# M5: Daily use

## Goal

Make Noxyn dependable and quick enough to open every day of the semester. Starts after M3 is merged, because most tasks here add tables.

## Tasks, in order

### D1: One-command start

The API serves the built UI, so one script starts everything on one port and opens the browser. The two-process development setup stays as it is.

Built as `start.ps1`: it runs `npm run build`, then the API in Release on `http://localhost:5190` with `Noxyn:WebDist` pointing at `web/dist`. Paths that are not files and not `/api` get `index.html`. The database moved to `%LOCALAPPDATA%\Noxyn\noxyn.db` (`Noxyn:DataDir` overrides it), and migrations now run on every start, not only in Development.

### D2: Backup and restore

- On startup, at most once a day, copy the database with SQLite's online backup and keep the latest 14 copies outside the repo.
- Settings gains "Restore from export", which reads the `/api/export` JSON, previews the counts, backs up first, then replaces the data in one transaction.

Built: backups are `%LOCALAPPDATA%\Noxyn\backups\noxyn-<Manila date>.db`, made on startup and pruned to the newest 14. `POST /api/restore/preview` checks a file and returns counts without changing anything; `POST /api/restore` makes a `-before-restore-` backup, then replaces tasks, schedule, notes, review cards, focus sessions and the Dojo and Career data (days, check-ins, dead links, settings, progress and user-added items) in one transaction. Courses are never touched (P8) apart from their mark and colour, and catalog (seed) Dojo and Career items stay as the catalog has them. A file with an unknown course code, duplicate ids, a card whose note is missing, a Dojo row pointing at a challenge or Career item that is neither in the file nor in the catalog, a date not written yyyy-MM-dd, an unknown check-in or Career status, or Dojo settings the Settings page would refuse is rejected whole. An export from before Dojo has no Dojo lists; restoring it keeps the current Dojo and Career data. A focus session whose task is not in the file (the export leaves out deleted tasks) keeps the session and drops the link; a Dojo check-in whose note is not in the file does the same.

### D3: Recurring tasks

Weekly repeats on chosen days until an end date, such as a lab report every Friday. Completing one occurrence leaves the others alone. Edits ask "this one" or "this and later".

Built: `POST /api/tasks/series` writes one ordinary task per date (at most 200, within a year), all sharing a `SeriesId`, so every screen, focus link, export and restore works unchanged. Due times are worked out in Manila time. `PUT` and `DELETE /api/tasks/{id}?scope=later` also change or delete the open occurrences due after this one; done ones are left alone. "This and later" copies the fields and the time of day but keeps each occurrence's own date. To change the weekdays or end date, delete this and later and make a new series (decided 2026-12-20). The new-task form has "Repeat weekly" with "Every day" and "Weekdays" shortcuts (daily repeats use these; monthly repeats were dropped, 2026-12-20); the due date's weekday is always included; editing a repeating task shows "This task / This and later" and a delete button; rows show "Weekly".

Class end dates (added 2026-12-20, the owner's request): Settings → Class schedule has a semester range (first and last day, `GET`/`PUT /api/semester`), and each class can have its own optional first and last class date. The calendar and the next-class card show a class only between its own dates, falling back to the semester's. Both are in the export and restored with it.

### D4: Calendar file import

- Upload an `.ics` file that the owner exported by hand, for example from UVEC if it offers one. Noxyn never fetches a URL or logs in (P1).
- Preview before saving. Items are keyed by source and event UID, so importing the same file twice adds nothing (P5), and fields the owner edited are kept. If the file has a new value for an edited field, the owner's edit wins and the preview shows the new value beside it.

Built: Settings → data/ → Calendar file. `POST /api/import/ics/preview` reads the text and changes no task; `POST /api/import/ics` imports the chosen items. The reader is hand-written (`Import/IcsReader.cs`): only events, times in UTC, a named zone or (with no zone) Manila, and an all-day event is due at 23:59 Manila. A `TaskImports` row per item, unique on source and event UID, remembers what the last import wrote, so a task field that differs from it was edited and is kept. A task the owner deleted is not brought back. A repeating event imports its first date only, and the preview says so. New events in the past start unticked; updates to imported tasks start ticked. **Not yet tried on a real export.** The rows are in the export; restoring a file from before them clears them, because they point at tasks by id.

### D5: Absence tracker

Log absences per class meeting and see how many remain before the course limit. The limit is editable per course and starts at 20% of class hours, labeled "check your syllabus".

Built: `absences/` on each course page except DOJO (one chair per hour of the limit, an empty one per hour missed), from `GET /api/absences`. Class hours are worked out from the course's weekly classes between their first and last dates (or the semester's), or typed by hand; with neither there is no limit and the section says what to set. It warns while there is still room: "near" means missing one more meeting (the course's longest class) would pass the limit. Absences and limits are in the export; restoring an older file leaves them as they are.

### D6: Course resources

A list of links per course: syllabus, handouts, Classroom page, references. Links only, no file uploads (G3).

Built: `links/` on each course page (`/api/links`). Each link has a kind (syllabus, handout, Classroom, reference, other), and only `http` and `https` addresses are accepted. Links are in the export; restoring an older file leaves them as they are.

### D7: Exam mode

Pick an exam task and its notes to get a countdown, the due review cards from those notes, and suggested focus blocks before the exam. Built on M3's review cards and focus timer.

Built: `/exam` (the Exam tab under Study, the menu or search) opens the next task of type Exam (or `?task=<id>`), from `GET /api/exams/{taskId}`. `PUT /api/exams/{taskId}/notes` saves which notes it covers (`ExamNotes`). The countdown uses Manila calendar days. Suggested blocks (`Domain/ExamBlocks.cs`) are 50 minutes: one a day in the last week and two a day in the last three days, at the first of 19:00, 16:00, 13:00 or 10:00 that is still ahead and clear of classes. They are not saved anywhere; "Start 50 minutes now" starts the focus timer on the exam. Chosen notes are in the export; restoring a file from before them clears them, because they point at tasks and notes by id.

### D8: Weekly review

One page for Sunday planning: finished last week, slipped, study minutes per course, cards due, and the coming week's load.

Built: `/weekly` ("Look back" on Today, the menu or search; accepts `?week=<any date in it>`), from `GET /api/weekly`. A week runs Monday to Sunday in Manila. Finished means completed that week; slipped means due that week, past, and still open. The coming week lists class hours and open tasks per day.

### Redesign fields and desktop app (added 2026-12-22)

Built for the UI redesign. Settings edits the semester name and the course mark and colour, and shows the backup info; the calendar plans and resizes the blocks.

- **Planned blocks:** a task has an optional `plannedStartAt` (sent with a UTC offset, stored in UTC) and `estimateMinutes` (5 to 600, in steps of 5) on `POST` and `PUT /api/tasks`. `PUT` replaces the whole task, so leaving them out or sending null clears them. "This and later" copies the estimate; each occurrence keeps its own planned start. A repeating series is made without either.
- **Task series skip dates:** `POST /api/tasks/series` accepts an optional `excludeDates` array of Manila `"yyyy-MM-dd"` dates to omit while keeping Manila times on every remaining occurrence.
- **Semester name:** `name` on `GET`/`PUT /api/semester`, trimmed, at most 80 characters, empty becomes null. `PUT` replaces all three fields.
- **Course mark and colour:** `PATCH /api/courses/{code}` with `{ mark, color }` changes only those two (P8); null or left out goes back to the default. `mark` is one of the course marks or course-editor marks in `web/src/design/marks.ts` (listed in `CourseEndpoints.Marks`), `color` is `#rrggbb`, stored in lowercase. An unknown code is 404 and DOJO is refused (400). Both come with `GET /api/courses`.
- **Note card counts:** `NoteSummary` includes `cardCount` (parsed `Q:`/`A:` cards, ignoring fenced code blocks) on `GET /api/notes` and `GET /api/notes/{id}/backlinks`.
- **Dojo plaque difficulties & Career reset:** `DojoRung` includes `levels` (difficulties of solved challenges ordered oldest solve first). `DELETE /api/dojo/career/items/{id}/progress` (and `PUT` with `status: "open"`) resets a Career item back to untracked.
- **Backup info:** `GET /api/backups/latest` returns `{ folder, lastBackupAt }`: the backup folder and the newest backup's file write time (`LastWriteTimeUtc`, daily or before-restore copies), or null. It writes nothing.
- **Desktop app mode:** `start-app.ps1` launches the compiled Release API silently with a Windows `NotifyIcon` tray menu and opens Edge in `--app` mode against `http://localhost:5190`, reusing the same web app manifest (`web/public/manifest.webmanifest`), icons (`noxyn.ico`, `icon-192.png`, `icon-512.png`), theme-color titlebar sync, database and `localStorage` as `start.ps1`. `install-desktop-shortcut.ps1` creates Desktop and Start Menu shortcuts.

All fields are in the export and restored with it. An export from before them still restores: tasks come back without a planned block, and the current course marks, colours and semester name stay. An export with no semester at all keeps the current semester, dates included. In a file that has those keys, null goes back to the default and a value is set.

## Expected behaviors (checkable)

1. One command serves the app and API from one port, and reloading a deep link such as `/notes/3` works.
2. Export, then restore into an empty database, then export again: the data is identical. An invalid file changes nothing.
3. A weekly task at 23:59 Manila time stays at 23:59 Manila on every occurrence.
4. Importing the same `.ics` twice creates no duplicates and keeps the owner's edits.
5. With 48 class hours and a 20% limit, the tracker allows 9.6 hours and warns before it is passed.
6. Exam mode lists only cards from the chosen notes.
7. The weekly review's study minutes match `GET /api/focus/stats` for the same week.

## To decide before starting

- ~~Where backups go~~ Decided 2026-12-20: `%LOCALAPPDATA%\Noxyn\backups`, next to the database at `%LOCALAPPDATA%\Noxyn\noxyn.db`.
- ~~Whether the `.ics` parser is a package or a small hand-written reader~~ Hand-written, no new package (2026-12-22). Still to test against a real export.

## Out of scope

Grades and honors planning (BELaude does this), OS notifications, sync between devices, UVEC automation and Google APIs (M0).

## Work split

- [x] D1 One-command start
- [x] D2 Backup and restore
- [x] D3 Recurring tasks
- [x] D4 Calendar file import (still to try on a real `.ics` export)
- [x] D5 Absence tracker
- [x] D6 Course resources
- [x] D7 Exam mode
- [x] D8 Weekly review
- [ ] Independent review (W5) and owner walkthrough
