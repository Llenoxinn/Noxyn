# Noxyn

A personal semester hub for 2nd Year, 2nd Semester (BS Computer Science, UP Cebu). It puts courses, tasks, assignments, a calendar, reviewer notes and course tools in one local web app.

## What it does

- **Dashboard:** what is due today and this week, across all courses.
- **Tasks & assignments:** manual tasks, plus coursework pulled read-only from Google Classroom.
- **Calendar:** deadlines and class schedule in one view.
- **Notes / reviewer:** Markdown notes per course and topic, with math, diagrams and code.
- **Course tools:** small study tools per course, e.g. an automata simulator for CMSC 141.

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
- **UI:** React + Vite + TypeScript
- **Integrations:** Google Classroom API (read-only OAuth scopes)
- **Runs:** locally only, for now

## Data sources and limits

- **Google Classroom:** the official API with read-only scopes, authorized by the owner's own account.
- **UVEC:** no scraping and no automated login. Only official export features (for example a calendar export URL, if the site offers one), or manual entry.

## Status

Planning. See [docs/specs/noxyn.md](docs/specs/noxyn.md) for the roadmap and [docs/specs/m0-classroom-spike.md](docs/specs/m0-classroom-spike.md) for the first milestone.
