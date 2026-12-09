# M1 — Skeleton

## Goal

A running, tested shell: an ASP.NET Core API that serves the 7 courses from SQLite, and a React app that shows them in a sidebar. Every check runs green, so M2 starts on solid ground.

## Contract between API and web

- API dev URL: `http://localhost:5180`, pinned in `src/Noxyn.Api/Properties/launchSettings.json`.
- Web dev URL: `http://localhost:5173`. The Vite dev server proxies `/api` to `http://localhost:5180`, so there is no CORS setup.
- `GET /api/courses` returns `200` with a JSON array ordered as in the README table:

```json
[{ "code": "ARTS 1", "title": "Critical Perspectives in the Arts", "type": "GE", "units": 3, "credited": true }]
```

`type` is one of `GE`, `Major` or `PE`. `PE 2` has `units: 2, credited: false`, because the table shows its units in parentheses.

## Expected behaviors (checkable)

1. `dotnet test` passes, and it includes a test that calls `GET /api/courses` and gets exactly the 7 courses in order.
2. `dotnet format --verify-no-changes` passes.
3. A fresh clone with no `.db` file creates the database by applying migrations on startup (dev only), and the seed data is present.
4. `npm run lint --prefix web`, `npm test --prefix web` and `npm run build --prefix web` pass.
5. The web app shows the 7 course codes and titles in a sidebar. If the API is down, it shows a visible error message instead of a blank page.
6. No `bin/`, `obj/`, `node_modules/`, `dist/` or `*.db` files are tracked.

## Libraries (P9)

- `Microsoft.EntityFrameworkCore.Sqlite` and `Microsoft.EntityFrameworkCore.Design`: the ORM and migrations tooling chosen in the roadmap.
- `Microsoft.AspNetCore.Mvc.Testing` (tests only): runs the real API in memory for endpoint tests.
- xUnit: the default .NET test framework, from the `dotnet new xunit` template.
- Vite + React + TypeScript: the chosen UI stack, from the `create-vite` `react-ts` template.
- Vitest + `@testing-library/react` + jsdom (dev only): component tests that share Vite's config.

## Out of scope

Tasks, a router, authentication, Classroom, styling beyond a clean readable layout, and deployment.

## Tasks

- [ ] B: `Noxyn.slnx`, `src/Noxyn.Api` (minimal API, `NoxynDbContext`, `Course` entity, seed data, first migration, `GET /api/courses`) and `tests/Noxyn.Api.Tests`.
- [ ] C: the `web/` Vite React TS app, the `/api` proxy, a `CourseSidebar` component with loading and error states, Vitest tests, and the `lint`, `test` and `build` scripts.
- [ ] Owner: run both and see the sidebar fill with courses.
