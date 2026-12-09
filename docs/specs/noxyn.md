# Noxyn — roadmap

## Goal

One local app for the 2nd Year, 2nd Semester courses: see what is due, track tasks, view a calendar, review notes and use small course tools. It replaces checking UVEC, Google Classroom and separate notes one by one.

## Decisions (2026-12-08)

| Topic | Decision | Why |
|---|---|---|
| Backend | ASP.NET Core Web API, .NET 10 LTS | Owner wants to learn C#/.NET. The server runs the Google OAuth code flow, so tokens never reach the browser. |
| UI | React + Vite + TypeScript | The most common split with an ASP.NET API; separate from the backend. |
| Data | SQLite via EF Core | Local, private, free. Migrations line up with CMSC 127. |
| Hosting | Local only (`localhost`) | Deployment waits until OAuth works. |
| Classroom | Official Classroom API, read-only scopes | Allowed and documented; nothing is written to Classroom. |
| UVEC | No scraping, no automated login | Avoid any risk to the school account. Use official exports or manual entry only. |

## Milestones

Each milestone gets its own `docs/specs/<name>.md` before work starts.

> **2026-12-08 update:** The owner deferred M0 (no Google API yet). M2 is now the full local app with Classroom as a placeholder; see [m2-full-app.md](m2-full-app.md). M3–M6 below are folded into M2 except the real Classroom sync.

- [ ] **M0 — Classroom API spike (deferred).** Prove that the up.edu.ph account can grant read-only Classroom access, or document the block and choose a fallback. See [m0-classroom-spike.md](m0-classroom-spike.md).
- [ ] **M1 — Skeleton.** Solution layout (`src/Noxyn.Api`, `tests/Noxyn.Api.Tests`, `web/`), SQLite + first migration, the 7 courses seeded, React shell with a sidebar of courses, and the Vite dev proxy to the API. Checks (`dotnet test`, `dotnet format --verify-no-changes`, `npm run lint`, `npm test`, `npm run build`) run green.
- [ ] **M2 — Tasks & assignments.** Create, edit, complete and delete tasks with course, due date, type (assignment, exam, reading, other) and priority. Today and This Week views.
- [ ] **M3 — Classroom sync.** Import coursework as tasks (source `classroom`, keyed by Classroom IDs so a re-sync updates and never duplicates), show announcements per course, and add a manual "Sync now" button.
- [ ] **M4 — Calendar.** Week and month views of tasks plus the weekly class schedule. Optional: UVEC calendar export (`.ics`) if UVEC offers one.
- [ ] **M5 — Notes / reviewer.** Markdown notes per course and topic with KaTeX math (CMSC 141, MATH 10), Mermaid diagrams (automata, ER diagrams), and code blocks (SQL, assembly). Search across notes. Review mode that hides answers.
- [ ] **M6 — Course tools.** One small tool per major course, picked when the course starts. Candidates: a DFA/NFA simulator (CMSC 141), an SQL playground (CMSC 127), a base/two's-complement converter (CMSC 133), and a citation/research-log helper (CMSC 106).

## Out of scope (needs an explicit request)

- Scraping UVEC or automating its login.
- Writing to Classroom (submitting work, posting).
- Multiple users, public deployment, a mobile app.
- AI features.
