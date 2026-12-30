# Noxyn

A local semester hub for 2nd Year, 2nd Semester BS Computer Science at UP Cebu. Courses, tasks, class schedule, Markdown notes, spaced-repetition cards, a focus timer, an F# theory lab, and a daily CTF check-in—all in one local app backed by SQLite.

## Screenshots

Captured from the redesign prototype (`prototype/`), now wired into the React app across all pages. Older M2 browser-pass screenshots live in [docs/screenshots/](docs/screenshots/).

![Noxyn Today view (green theme)](docs/screenshots/redesign/today-green.png)

| Today (dark) | Tasks (dark) |
| --- | --- |
| ![Today dark](docs/screenshots/redesign/today-dark.png) | ![Tasks dark](docs/screenshots/redesign/tasks-dark.png) |
| Calendar (paper) | Study notes (green) |
| ![Calendar paper](docs/screenshots/redesign/calendar-paper.png) | ![Study notes green](docs/screenshots/redesign/study-green.png) |
| Review code question (midnight) | Focus timer (dark) |
| ![Review code midnight](docs/screenshots/redesign/review-code-midnight.png) | ![Focus dark](docs/screenshots/redesign/focus-dark.png) |
| Dojo (rose) | Career roadmap (paper) |
| ![Dojo rose](docs/screenshots/redesign/dojo-rose.png) | ![Career paper](docs/screenshots/redesign/career-paper.png) |

<details>
<summary>Mobile (Today, dark, 390 px)</summary>

![Today mobile dark](docs/screenshots/redesign/today-mobile-dark.png)

</details>

## What's inside

- **Today & Tasks:** What's due today and this week across all courses, with weekly repeats (`Repeat weekly`, skip dates), Undo on delete, and a Classroom placeholder until M0/M6 connect.
- **Calendar & Schedule:** Deadlines and class meetings by day, week, or month, with a draggable inbox, "Fit it in", and resizable planned blocks. Class schedules respect semester and per-class start/end dates.
- **Notes, Files & Review:** Three-column Markdown notes (`/notes`) with math, diagrams, code blocks, `[[Note title]]` backlinks, sources stack, `Make a card`, and broken-block warnings (`cardProblems`). Local **Files** shelf (`/files`, [spec](docs/specs/files.md)) with PDF page rendering, highlights, and syllabus date import. Spaced-repetition flashcards plus JavaScript, x86, and SQL code & trace questions (`/review`, [format](docs/specs/code-questions.md)).
- **Focus & Poster Studio:** Focus timer drawn as a tower of lit windows with a 7-day skyline (`/focus`), and shareable semester/week/review/Dojo/focus/Career posters exported as PNG or PDF (`/poster`).
- **Daily Tools (M5):** `.ics` calendar file import in Settings > Data, per-course absence tracker and resource links on Course pages, **Exam mode** (`/exam`) and **Weekly review** (`/weekly`) in the Menu drawer.
- **F# Theory lab:** Built in `src/Noxyn.Theory` and called by the API—regex to minimal DFA and equivalence, CFG to CNF with CYK parsing, Turing machine simulator, database normalization, IEEE 754 float inspector, and generated practice exercises.
- **Dojo (`/dojo`, shortcut `g d`):** Daily CTF check-in recommending external challenges, lessons, and writeups across web, forensics, pwn, reversing, stego, and OSINT. Noxyn only links out—it never hosts challenges. Includes streaks, a technique index, warnings for live-malware/untrusted-binary links, and a **Career** tab (`/dojo/career`).
- **Settings, Backups & Export:** Five themes + System, accent, sounds (off by default), semester name/dates, course marks and colours, daily SQLite online backup (latest 14 kept), plus JSON export and transactional restore in Settings.

## Stack & layout

| Path | What it is |
| --- | --- |
| `src/Noxyn.Api` | ASP.NET Core (.NET 10 LTS) minimal API, EF Core, SQLite |
| `src/Noxyn.Theory` | F# library for automata, grammars, Turing machines, normalization, floats, and practice generation |
| `web/` | React + Vite + TypeScript frontend |
| `prototype/` | Standalone HTML/CSS/JS redesign prototype and Playwright checks |
| `tests/` | `Noxyn.Api.Tests` (xUnit) and `Noxyn.Theory.Tests` |

## Courses

| Type | Code | Title | Units |
| --- | --- | --- | --- |
| GE | ARTS 1 | Critical Perspectives in the Arts | 3 |
| GE | MATH 10 | Mathematics, Culture and Society | 3 |
| Major | CMSC 106 | Research Methods for Computer Science | 3 |
| Major | CMSC 127 | File Processing and Database Systems | 3 |
| Major | CMSC 133 | Introduction to Computer Organization, Architecture, and Machine-level Programming | 3 |
| Major | CMSC 141 | Introduction to the Theory of Computation | 3 |
| PE | PE 2 | | (2) |

## Run it

Prerequisites: **.NET 10 SDK** and **Node 24** on Windows 11.

```powershell
dotnet tool restore
npm install --prefix web
```

**Daily use, web (one command, one port):**

```powershell
powershell -ExecutionPolicy Bypass -File start.ps1
```

Builds the UI, starts the API in Release mode on <http://localhost:5190>, and opens the browser. Press `Ctrl+C` to stop.

**Desktop app mode (standalone window, same design and data):**

```powershell
powershell -ExecutionPolicy Bypass -File start-app.ps1
```

This runs the compiled Release API directly without a console window, keeps a system-tray icon (`Open Noxyn`, `Open in Browser`, `Quit Noxyn`), and opens Microsoft Edge in `--app` mode against the same `http://localhost:5190` origin (so SQLite data, theme, accent and sounds stay shared with the web app). Pass `-Rebuild` after pulling changes. Run `powershell -ExecutionPolicy Bypass -File install-desktop-shortcut.ps1` once to add Desktop and Start Menu shortcuts.

**Development (hot reload, two processes):**

```powershell
dotnet run --project src/Noxyn.Api   # API on http://localhost:5180
npm run dev --prefix web             # UI on http://localhost:5173 (proxies /api)
```

Press `Ctrl+K` to search and `?` for keyboard shortcuts.

### Data & backups

- Database: `%LOCALAPPDATA%\Noxyn\noxyn.db` (outside the repo, so deleting a checkout never loses data). Migrations run automatically on startup. Set `Noxyn:DataDir` to override the folder.
- Daily backups: `%LOCALAPPDATA%\Noxyn\backups` (newest 14 daily + 5 before-restore copies kept). To roll back, stop Noxyn and copy a backup over `noxyn.db`.

### Checks

```powershell
dotnet test
dotnet format --verify-no-changes
npm run lint --prefix web
npm test --prefix web
npm run build --prefix web
```

## Status

| Milestone | State | Notes |
| --- | --- | --- |
| [M0](docs/specs/m0-classroom-spike.md) | Deferred | Google Classroom read-only OAuth spike (`src/Noxyn.Spike`) |
| [M1](docs/specs/m1-skeleton.md) | Done | Solution, SQLite DB, seeded courses, React shell |
| [M2](docs/specs/m2-full-app.md) | Done | Tasks, schedule, calendar, notes, 4 course tools, Classroom placeholder, Apps |
| [M3](docs/specs/m3-more.md) | Done | Spaced repetition, backlinks, day timeline, focus timer |
| [M4](docs/specs/m4-theory-lab.md) | Done | F# theory lab (regex, grammar, Turing machine, normalization, float, practice) |
| [M5](docs/specs/m5-daily-use.md) | In progress | D1–D8 built (one-command + desktop app mode, backups/restore, recurring tasks, `.ics` import, absences, course links, exam mode, weekly review) + UI redesign, Files, code questions, Poster studio; `.ics` import still to try on a real export |
| M6 | Not started | Google Classroom sync (depends on M0) |
| [M7](docs/specs/m7-dojo.md) | Done | Dojo daily CTF check-in and Career tab |

Full roadmap: [docs/specs/noxyn.md](docs/specs/noxyn.md).

## Limits & ground rules

- **Local only:** No multi-user auth, public deployment, or mobile app.
- **Google Classroom:** Official API with read-only OAuth scopes only, authorized by the owner's account. Nothing is ever written back to Classroom.
- **UVEC:** Never scraped or automated. Data enters only via official exports (e.g. `.ics`) or manual entry.
- **Grades:** Handled separately by BELaude, not here.
