# Session A: finish M3

Paste everything below the line into the first Claude session.

---

You are Session A on Noxyn. Finish M3, which is about half-built. Another session (B) is building M4 in F# at the same time.

**Set up first:** from any Noxyn checkout, create a new worktree on a new branch `feat/m3-app` from `docs/m4-plan`. This is a deliberate exception to G7: the plan is not on `main` yet, and all worktrees share this local repo. Run `dotnet tool restore` and `npm ci --prefix web` in it.

**Then read, in that new worktree:** `AGENTS.md`, the top entry of `docs/devlog.md`, and `docs/specs/m3-more.md`. The copies in the older worktrees are out of date.

**This prompt is my go for M3.** Commit locally without asking. Do not push, open a pull request, merge to `main`, or delete any branch or worktree.

## Starting state (checked 2026-12-15)

Run `git worktree list` to find each branch's folder. The agents that made them are no longer running. The worktrees are locked and several hold **uncommitted work that exists nowhere else**, so never reset, clean, stash or remove them.

| Branch | Committed | Still uncommitted or missing |
|---|---|---|
| `fix/m2-review` | R1, R2, R5, R7 | R3, R4, R6, R8, R9, R10, R11 not started |
| `feat/backlinks` | API | UI, uncommitted |
| `feat/review` | API | UI, uncommitted |
| `feat/timeline` | Overlap fix, layout logic | Day view and drag, uncommitted |
| `feat/focus` | API, timer logic | Page, pill and stats, uncommitted |
| `feat/grades` | | **Dropped.** BELaude covers grades. Do not finish, merge or delete it |

## Queue

1. **Save the work.** In each of the four `feat/` worktrees above, read the uncommitted diff, finish what the spec still asks for, run the checks, then commit it in atomic pieces.
2. **Finish R** on `fix/m2-review`: R3, R4, R6, R8, R9, R10, R11, with a failing test first and one commit each. R11 adds a migration named `AddTaskSoftDelete`.
3. **Integrate** on `feat/m3-app`. Merge in this order: `fix/m2-review`, `feat/backlinks`, `feat/review`, `feat/timeline`, `feat/focus`. Run the checks after each merge.
   - Expect conflicts in `NoteEndpoints.cs`, `ExportEndpoints.cs`, `NoxynDbContext.cs`, `Program.cs`, `App.tsx`, `nav.ts`, `useHotkeys.ts` and `TodayPage.tsx`. Keep both sides.
   - Never hand-merge `NoxynDbContextModelSnapshot.cs`. When a branch's migration conflicts, keep the snapshot already on `feat/m3-app`, drop the incoming migration files, and generate that migration again with `dotnet ef migrations add <same name> --project src/Noxyn.Api`.
   - Test the migrations on an empty database and on an M2 database with data. To make one, run the API from `origin/main` with `ConnectionStrings__Noxyn` pointing to a file outside the repo, then add a few tasks, slots and notes through the API.
4. **Verify in a browser.** Go through the spec's expected behaviors at desktop width and 360 px.
5. **Wrap up.** Update `README.md`, tick only what passes, run the W5 review, show me the findings, and give me the W8 walkthrough.

Stop there and wait. M5 (`docs/specs/m5-daily-use.md`) is next for you, but only after M3 is merged and I say go.

## Stay out of Session B's files

`src/Noxyn.Theory/`, `tests/Noxyn.Theory.Tests/`, `TheoryEndpoints.cs`, `Noxyn.slnx`, `web/src/data/tools.ts`, `web/src/pages/ToolPage.*`, and new folders in `web/src/features/tools/`. You own all database tables and migrations.

You both edit `Program.cs`: add only your own `Map…Endpoints()` lines.

## Devlog

Write your entry in the main checkout's `docs/devlog.md` (the first folder in `git worktree list`), because each worktree has its own copy. Re-read it just before writing, and add only your own entry.

## Memory limit

This PC has 5.7 GB of RAM, and web tests crash when it runs out. Run them as `npm test --prefix web -- --maxWorkers=2`, run one check at a time, and do not start subagents in parallel. If a worker crashes or times out without a failed assertion, the other session is probably testing: wait and re-run before changing code.

## Commits

One change per commit, Conventional Commits, checks green before each, no tool attribution. If the subject needs "and", split it.
