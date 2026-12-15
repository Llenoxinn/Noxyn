# Session B: build the F# theory lab (M4)

Paste everything below the line into the second Claude session.

---

You are Session B on Noxyn. Build M4, a set of course tools written in F#. Another session (A) is finishing M3 at the same time.

**Set up first:** from any Noxyn checkout, create your own worktree on a new branch `feat/theory-lab` from `docs/m4-plan`, and work only there. This is a deliberate exception to G7: the plan is not on `main` yet, and all worktrees share this local repo. Run `npm ci --prefix web` in it.

**Then read:** `AGENTS.md`, the top entry of `docs/devlog.md`, and `docs/specs/m4-theory-lab.md`. Look at `web/src/features/tools/dfa/` and `web/src/data/tools.ts` to see how a tool is built today.

**This prompt is my go for M4.** Commit locally without asking. Do not push, open a pull request, merge to `main`, or delete any branch or worktree.

## Queue

Work in this order and finish each item before the next: F0, F1, F2, F5, F6, F3, F4, F7. That covers three courses early and leaves the generator until the tools it depends on exist.

For each item:

1. Write failing F# tests from the spec's expected behaviors, then the F# logic.
2. Add the C# endpoint, with tests for a success, a 400 and each limit.
3. Add the React tool and its tests.
4. Run every repo check, then commit.
5. Explain the new F# to me in under 10 lines. I am new to F#, so define each term in one sentence (P9).

After F2, stop and show me the regex lab running before you continue.

At the end: leave `README.md` to Session A until M3 has merged, then add the theory tools to it. Tick only what passes, run the W5 review, show me the findings, and give me the W8 walkthrough.

## Facts already checked

- The C# API can reference an F# library, and `dotnet test` runs both test projects.
- `dotnet format` skips F# projects with a message and still exits 0, so set `TreatWarningsAsErrors` in both `.fsproj` files.
- F# compiles files in the order the `.fsproj` lists them.
- Map F# unions to C# records before returning JSON.
- Draw diagrams with the existing `MermaidBlock` component. Do not change it: Session A is editing its internals.

## Stay out of Session A's files

Everything under `Data/` and `Domain/`, all migrations, every existing endpoint file, and in `web/src/`: `api/`, `shell/`, `pages/` (except `ToolPage.*`), `App.tsx`, `features/notes/`, `features/calendar/` and `features/tools/dfa/`. M4 needs no tables. If you think it does, stop and ask.

You both edit `Program.cs`: add only `app.MapTheoryEndpoints();`.

M3 merges first. After it does, merge `main` into your branch (no rebase) and run the checks again.

## Devlog

Write your entry in the main checkout's `docs/devlog.md` (the first folder in `git worktree list`), because each worktree has its own copy. Re-read it just before writing, and add only your own entry.

## Memory limit

This PC has 5.7 GB of RAM, and web tests crash when it runs out. Run them as `npm test --prefix web -- --maxWorkers=2`, run one check at a time, and do not start subagents in parallel. If a worker crashes or times out without a failed assertion, the other session is probably testing: wait and re-run before changing code.

## Commits

One change per commit, Conventional Commits, checks green before each, no tool attribution. Good splits: `feat(theory): parse regular expressions`, `feat(theory): build NFAs from regexes`, `feat(api): add regex compile endpoint`, `feat(web): add regex lab`.
