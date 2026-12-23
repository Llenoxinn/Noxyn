# M3: Review fixes and more features

## Goal

Fix every finding from the M2 independent review, then add four features: spaced-repetition review, note backlinks, a day timeline with an unscheduled inbox, and a focus timer. Everything stays local. Classroom stays a placeholder, so no outbound requests.

## Shared rules for this milestone

- **Migrations:** parallel agents each add their own EF Core migration, named after the feature (`AddReviewCards`, `AddFocusSessions`). At integration the orchestrator may replace these with one combined migration; nothing is released yet. Never edit existing migrations.
- **Endpoints:** each feature adds one `Endpoints/<Feature>Endpoints.cs` with a `Map<Feature>Endpoints()` extension method. Wiring it up adds one line in `Program.cs`.
- **Export:** `GET /api/export` includes every new table.
- **New pages:** each gets a route in the router, a nav item in the shell (sidebar plus the mobile "More" sheet), palette commands, and a `g <key>` shortcut only where listed.
- **Dates:** UTC in storage, Manila in the UI (P6). Every endpoint gets xUnit tests. Every logic module gets Vitest tests written first.

## R: Review fixes (`fix/m2-review`)

1. API: reject date-times without an offset (`DateTimeKind.Unspecified`) with a 400 field error, instead of silently treating them as UTC.
2. Web: one shared `lib/mermaid.ts` (lazy import, `securityLevel: 'strict'`, theme from the current color scheme, re-initialized when the theme changes), used by both `MermaidBlock` and the DFA tool.
3. Web: reschedule, complete and undo act on the latest cached task (via the queryClient), not a stale snapshot. Undo restores only the fields it changed.
4. Web: the TaskSheet title `maxLength` is 200, matching the API.
5. API: excerpt truncation never splits a surrogate pair.
6. API: size caps, each returning a 400 field error: note body ≤ 200,000 chars, ≤ 20 tags of ≤ 40 chars each (trimmed, de-duplicated case-insensitively), task details ≤ 5,000, room ≤ 60. Titles and tags are trimmed.
7. API: the excerpt is readable plain text. Remove fenced code blocks, `$$…$$` blocks and Mermaid; replace inline `$…$` with its content minus backslash commands (e.g. `\varphi` becomes `φ` where a small map knows it, otherwise the command name is dropped); strip `||` spoiler delimiters, keeping their text. Tests cover each case.
8. Web: the NextClassCard lays out cleanly at 360 px (course and countdown on line 1, time and room on line 2, no orphan separators).
9. API: note search is case-insensitive for non-ASCII text too (filter in memory after a coarse SQL filter is fine at this data size).
10. API: malformed JSON enum values return `ValidationProblemDetails` with an error keyed by the field name.
11. Undo of Drop keeps the original id: add `POST /api/tasks/{id}/restore` backed by a soft delete (`deletedAt`). `DELETE` sets `deletedAt`, and deleted tasks are hidden everywhere. A purge of rows soft-deleted more than 30 days ago runs on startup.

The week-view pill overlap is fixed by U, not R.

## S: Spaced-repetition review (`feat/review`)

- **Card identity:** each `Q:`/`A:` pair in a note gets `cardKey = sha1(noteId + normalized question)`, so editing the answer keeps the progress. Cards are parsed on the server whenever a note is saved; the parser mirrors `parseCards.ts`, and both have the same test cases.
- **Leitner boxes 1–5:** intervals of 1, 2, 4, 8 and 16 days. "Got it" moves the card up a box (capped at 5); "Again" sends it back to box 1, due today. New cards start in box 1, due now.
- **API:**
  - `GET /api/review/due?courseCode=` returns `ReviewCard[]` (`cardKey, noteId, noteTitle, courseCode, question, answer, box, dueAt`).
  - `POST /api/review/{cardKey}` with `{ "result": "again" | "good" }` returns the updated card.
  - `GET /api/review/stats` returns due counts per course plus the total, and `boxes`: how many cards (due or not) are in each of the five Leitner boxes.
  - Cards whose Q/A pair is removed from the note are deleted on save.
- **UI:**
  - Route `/review` (nav item "Review", shortcut `g r`) with a course filter and a session of due cards (question, then reveal, then Again / Got it, with progress, end summary and the next due date).
  - A Today card: "N cards due" with a Start button.
  - The CoursePage practice button links to the review session filtered to that course.

## T: Note backlinks (`feat/backlinks`)

- `[[Note title]]` in Markdown links to the note with that title, matched case-insensitively and course-agnostic. Unknown titles render as a muted "missing" link that offers "Create note".
- `GET /api/notes/{id}/backlinks` returns `NoteSummary[]` for notes whose body contains `[[<this title>]]`.
- NotePage gets a "Linked from" panel. The editor autocompletes note titles after typing `[[`.
- MarkdownView handles `[[…]]` with a remark plugin, unit-tested and skipped inside code blocks.

## U: Day timeline and inbox (`feat/timeline`)

- The calendar gets a third view, **Day**. The SegmentedControl reads Month | Week | Day. It shows a time grid (7:00–21:00) with classes and tasks, plus an **Inbox** column of open tasks with no due date.
- **Time-blocking:** drag a task from the Inbox onto the grid, or press Enter on a focused inbox task and pick a time with the keyboard. Either sets `dueAt` to that slot through `PUT /api/tasks/{id}`. Drag uses native pointer events with no library, and a keyboard alternative is required.
- **Fix:** in week and day views, tasks never overlap class blocks. Task markers sit in a narrow lane on the right of the column; class blocks at the same time sit side by side.

## V: Grades tracker (dropped 2026-12-15)

The owner's BELaude app already covers grades and honors planning, so Noxyn links to it from Apps and does not duplicate it. The partial work on `feat/grades` is not merged.

## W: Focus timer and study stats (`feat/focus`)

- **Data:** `FocusSession { id, courseCode?, taskId?, startedAt, endedAt, plannedMinutes, completed }`.
- **API:** `POST /api/focus` (create on finish), `GET /api/focus?from=&to=`, and `GET /api/focus/stats?from=&to=`, which returns minutes per course and per day.
- **UI:**
  - A compact timer in the shell header, plus a full `/focus` page (nav item "Focus", shortcut `g f`).
  - 25/5 Pomodoro by default, with 50/10 and custom options. Pick a course and an optional task.
  - Start, pause, skip and stop. It stays accurate across tabs and reloads by storing the end timestamp in `localStorage`, wrapped in try/catch.
  - Optional sound via the Web Audio API beep, with no audio files. Tab title countdown. Respects reduced motion.
- **Stats:** this week's study minutes per course as bars with labels, and a 7-day total on Today.

## Expected behaviors (checkable)

1. All R items have tests (API in xUnit, web in Vitest) and pass.
2. Reviewing a card "good" from box 1 makes it due 2 days later; "again" makes it due today in box 1.
3. Renaming a note's answer keeps the card's box; changing the question creates a new card.
4. `[[Two's complement]]` links correctly, and that note's "Linked from" lists the linking note.
5. Dropping an inbox task on 14:00 Thursday in the day view sets `dueAt` to 06:00Z that day.
6. The focus timer survives a reload mid-session, and a completed session appears in stats.
7. All checks are green: `dotnet test`, `dotnet format --verify-no-changes`, `npm run lint` (0 warnings), `npm test`, `npm run build`.

## Out of scope

Grades (BELaude), Google APIs (M0), notifications or OS alerts, recurring tasks (M5), sync between devices.

## Work split

- [x] R1 Reject date-times without an offset
- [x] R2 Shared Mermaid setup
- [x] R3 Task actions use the latest task
- [x] R4 Task title limit of 200
- [x] R5 Surrogate-safe excerpts
- [x] R6 Size caps
- [x] R7 Readable excerpts
- [x] R8 Next-class card at 360 px
- [x] R9 Non-ASCII note search
- [x] R10 Enum errors keyed by field
- [x] R11 Soft delete and restore
- [x] S Spaced-repetition review
- [x] T Note backlinks
- [x] U Day timeline and inbox
- [x] W Focus timer and study stats
- [x] Integration on `feat/m3-app`
- [ ] Independent review (W5) and owner walkthrough
