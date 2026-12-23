# Noxyn

A personal semester hub for 2nd Year, 2nd Semester (BS Computer Science, UP Cebu). It puts courses, tasks, assignments, a calendar, reviewer notes and course tools in one local web app.

## What it does

- **Dashboard:** what is due today and this week, across all courses.
- **Tasks & assignments:** manual tasks, plus coursework pulled read-only from Google Classroom.
- **Calendar:** deadlines and class schedule by day, week or month. Plan work by dragging it in or with "Fit it in", which stays before the due time and never over a class.
- **Notes / reviewer:** Markdown notes per course and topic, with math, diagrams and code.
- **Review and focus:** spaced-repetition cards and code questions from notes, a day timeline for time-blocking, and a Pomodoro focus timer with study stats.
- **Your data stays safe:** the database is backed up once a day (latest 14 kept), and Settings can export everything as JSON or restore from an export.
- **Dojo:** a daily CTF check-in (`/dojo`) that recommends external challenges, lessons and writeups across web, forensics, pwn, reversing, stego and OSINT. Noxyn only links out; you solve on the platform and check in with what you learned. It also has a streak, progress, a technique index and a Career tab of certifications, courses and competitions with résumé lines.
- **Course tools:** small study tools per course, e.g. an automata simulator for CMSC 141, plus an F# theory lab: regex to minimal DFA and equivalence, grammar to CNF with CYK, a Turing machine, database normalization, an IEEE 754 float inspector and seeded practice exercises.

## Courses

| Type | Code | Title | Units |
|---|---|---|---|
| GE | ARTS 1 | Critical Perspectives in the Arts | 3 |
| GE | MATH 10 | Mathematics, Culture and Society | 3 |
| Major | CMSC 106 | Research Methods for Computer Science | 3 |
| Major | CMSC 127 | File Processing and Database Systems | 3 |
| Major | CMSC 133 | Introduction to Computer Organization, Architecture, and Machine-level Programming | 3 |
| Major | CMSC 141 | Introduction to the Theory of Computation | 3 |
| PE | PE 2 | | (2) |

## Stack

- **API:** ASP.NET Core (.NET 10 LTS), EF Core, SQLite
- **Theory tools:** F# library (`src/Noxyn.Theory`) called by the API
- **UI:** React + Vite + TypeScript
- **Integrations:** Google Classroom API (read-only OAuth scopes)
- **Runs:** locally only, for now

## Data sources and limits

- **Google Classroom:** the official API with read-only scopes, authorized by the owner's own account.
- **UVEC:** no scraping and no automated login. Only official export features (for example a calendar export URL, if the site offers one), or manual entry.

## Status

M2 (the full local app) is built: tasks, schedule, calendar, notes with math, diagrams and review mode, four course tools, a Classroom placeholder (sample data only) and an Apps launcher, all backed by the local API and SQLite. M3 is merged: fixes from the M2 review, spaced-repetition review cards (`/review`), note backlinks with `[[Note title]]`, a calendar day view with an inbox you can drag tasks from, and a focus timer with weekly stats (`/focus`). M4 adds the F# theory lab under Tools: regex lab, grammar lab, Turing machine, normalization lab, float inspector, and regex and key practice. M7 adds Dojo (`/dojo`, shortcut `g d`): a frozen daily set chosen by weekday and mode, check-ins that can become DOJO notes, warnings before live-malware or untrusted-binary links, and the Career tab (`/dojo/career`). M5 (daily use) has started: `start.ps1` runs everything on one port, the database is backed up daily and can be restored from an export in Settings, and tasks can repeat weekly ("Repeat weekly" in the new-task form). Settings edits the semester (name and dates), the class schedule, each course's mark and colour, the theme and accent, sounds (off until switched on; actions, keyboard click, focus bell and volume), which page Noxyn opens with, what a change to a repeating task does, and the Dojo settings, where every tap saves at once. It also shows the latest backup and its folder. The calendar sets a task's planned start and estimate ([spec](docs/specs/m5-daily-use.md)). On `/review`, a fenced `review code js` or `review trace sql` block in a note becomes a code question in the same boxes as the cards, in JavaScript, x86 or SQL, run against its tests on this machine ([format](docs/specs/code-questions.md)). Google Classroom is not connected yet (M0 is deferred). See [docs/specs/m2-full-app.md](docs/specs/m2-full-app.md) for the spec, [docs/specs/noxyn.md](docs/specs/noxyn.md) for the roadmap and [docs/specs/m0-classroom-spike.md](docs/specs/m0-classroom-spike.md) for the Classroom milestone.

Screenshots from a real browser pass are in [docs/screenshots/](docs/screenshots/).

## Run it

Prerequisites: .NET 10 SDK and Node 24 on Windows 11.

```
dotnet tool restore
npm install --prefix web
```

**Daily use, one command:**

```
powershell -ExecutionPolicy Bypass -File start.ps1
```

It builds the UI, serves the app and the API together on <http://localhost:5190> and opens the browser. Ctrl+C stops it.

**Development, two processes with hot reload:**

```
dotnet run --project src/Noxyn.Api     # API on http://localhost:5180
npm run dev --prefix web               # UI on http://localhost:5173, proxies /api to the API
```

Open <http://localhost:5173>. Press `Ctrl+K` to search and `?` for shortcuts.

The database is `%LOCALAPPDATA%\Noxyn\noxyn.db`, outside the repo, so deleting a checkout never loses it. The API creates it and applies migrations on every start. Set `Noxyn:DataDir` to move the folder. Daily backups go to `%LOCALAPPDATA%\Noxyn\backups`; to roll back, stop Noxyn and copy a backup over `noxyn.db`.

Checks (all must pass before a commit):

```
dotnet test
dotnet format --verify-no-changes
npm run lint --prefix web
npm test --prefix web
npm run build --prefix web
```
