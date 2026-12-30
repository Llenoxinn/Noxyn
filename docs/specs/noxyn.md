# Noxyn — roadmap

## Goal

One local app for the 2nd Year, 2nd Semester courses: see what is due, track tasks, view a calendar, review notes and use small course tools. It replaces checking UVEC, Google Classroom and separate notes one by one. It also has Dojo, a daily security-practice area that may outlive the semester (see [m7-dojo.md](m7-dojo.md)).

## Decisions (2026-12-08)

| Topic | Decision | Why |
|---|---|---|
| Backend | ASP.NET Core Web API, .NET 10 LTS | Owner wants to learn C#/.NET. The server runs the Google OAuth code flow, so tokens never reach the browser. |
| UI | React + Vite + TypeScript | The most common split with an ASP.NET API; separate from the backend. |
| Data | SQLite via EF Core | Local, private, free. Migrations line up with CMSC 127. |
| Hosting | Local only (`localhost`) | Deployment waits until OAuth works. |
| Classroom | Official Classroom API, read-only scopes | Allowed and documented; nothing is written to Classroom. |
| UVEC | No scraping, no automated login | Avoid any risk to the school account. Use official exports or manual entry only. |

## Decisions (2026-12-15)

| Topic | Decision | Why |
|---|---|---|
| Second language | F# for the theory tools, as a library the C# API calls | The owner wants to try a less common stack. F# fits automata and grammars, and nothing existing is rewritten. |
| PHP/Laravel | Not used | It would replace or duplicate the working API. |
| Grades | Left to BELaude, linked from Apps | It already exists. |

## Architecture

```
React + Vite + TypeScript (web/)
        |  /api
ASP.NET Core API, C# (src/Noxyn.Api)
        |-- EF Core -> SQLite
        |-- Noxyn.Theory, F# (src/Noxyn.Theory, M4)
        `-- IClassroomSource (sample data now, Google after M0)
```

## Milestones

Each milestone gets its own `docs/specs/<name>.md` before work starts.

> **2026-12-15 update:** renumbered to match what was built. The original M4 (calendar), M5 (notes) and M6 (course tools) shipped inside M2, and Classroom sync moved from M3 to M6.

- [ ] **M0: Classroom API spike (deferred by the owner).** Prove that the up.edu.ph account can grant read-only Classroom access, or document the block and choose a fallback. See [m0-classroom-spike.md](m0-classroom-spike.md).
- [x] **M1: Skeleton.** Solution, database, seeded courses and the React shell. See [m1-skeleton.md](m1-skeleton.md).
- [x] **M2: Full local app.** Tasks, calendar, notes, four course tools, the Classroom placeholder and Apps. The owner walkthrough is still pending. See [m2-full-app.md](m2-full-app.md).
- [x] **M3: Review fixes and study features.** Spaced repetition, backlinks, day timeline and focus timer. The owner walkthrough is still pending. See [m3-more.md](m3-more.md).
- [x] **M4: Theory lab in F#.** Regex, grammar, Turing machine, normalization and float tools, plus generated practice. The owner walkthrough is still pending. See [m4-theory-lab.md](m4-theory-lab.md).
- [ ] **M5: Daily use.** One-command start, backups, recurring tasks, calendar file import, absences, resources, exam mode and weekly review. All eight parts (D1 to D8) plus the UI redesign, Files, code questions, Poster studio and desktop app mode are built; the calendar import still needs a try on a real export, and the owner walkthrough is pending. See [m5-daily-use.md](m5-daily-use.md).
- [ ] **M6: Classroom sync.** Import coursework as tasks, keyed by Classroom IDs so a re-sync never duplicates, with announcements and a "Sync now" button. Needs M0 first.
- [x] **M7: Dojo.** A daily CTF check-in that recommends external challenges, lessons and writeups (it never hosts them), with check-in reflections, ladders, a streak, a technique index and a Career tab. The owner walkthrough is still pending. See [m7-dojo.md](m7-dojo.md).

## Out of scope (needs an explicit request)

- Scraping UVEC or automating its login.
- Writing to Classroom (submitting work, posting).
- Multiple users, public deployment, a mobile app.
- AI features.
- Grades and honors planning (BELaude does this).
