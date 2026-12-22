# Session: build M7 Dojo

Paste everything below the line into a fresh Claude session.

---

You are building M7 (Dojo) on Noxyn: a daily CTF check-in that links out to external challenges, lessons and writeups. The spec and the full seed catalog are done. You write the code.

**Set up first:** work in the worktree that has branch `feat/dojo` checked out (run `git worktree list` to find it; it may be `C:/Users/Dexter/orca/workspaces/Noxyn/elephantfish`). The branch has no upstream on purpose. Run `git fetch` and, if `origin/main` has moved, rebase `feat/dojo` onto it before you start. Run `dotnet tool restore` and `npm ci --prefix web`.

**Then read:** `AGENTS.md`, the top entry of `docs/devlog.md` in the main checkout (the first folder in `git worktree list`), and `docs/specs/m7-dojo.md` in full. The spec is the source of truth; ask me before changing a rule in it.

**This prompt is my go for M7.** Commit locally without asking. Do not push, open a pull request, merge to `main`, or delete any branch or worktree.

## Starting state (2026-12-20)

- M3 and M4 are merged on `main`. M5 (daily use) and M6 (Classroom sync) are not built.
- `src/Noxyn.Api/Dojo/Catalog/*.json`: 365 seed items in six files (one per category), with challenges, lessons, 41 standalone writeups (`wu-*`) and 13 Rung 0 setup items (`setup-<value>`). Each batch was approved by me, so do not edit item content without asking. You may fix a schema problem the catalog test finds, and tell me.
- `src/Noxyn.Api/Dojo/Career/career.json`: 45 approved Career items (certs, courses, competitions; spec section "Career"). Same rule: do not edit content without asking.
- No Dojo code exists yet.

## Queue

1. **P8 exception.** Edit the local `AGENTS.md` P8 so the `DOJO` pseudo-course is allowed alongside the 7 fixed courses (it holds promoted Dojo notes; it is not a real course). `AGENTS.md` is never committed (G11).
2. **Data.** Entities and the single migration `AddDojo` (tables in the spec's Data and Career sections), seeding `DOJO`, the startup catalog upsert by `id` (re-seeding updates, never duplicates, never overwrites `source = "user"`), and export of every Dojo table.
3. **Catalog tests first.** The rules in the spec's Tests and Career sections, run against the real JSON files.
4. **Selector.** A pure, clock-injected service: weekday map with the Friday ISO-week alternation and Saturday weakest pick, the ladder pick with the `requires` filter, the setup fallback exactly as the spec words it, two strikes, the frozen day and single reroll, Manila midnight, and the lenient streak. Then the Career progress rules and prep count. Write the xUnit tests listed in the spec (Tests and Career sections) before each piece.
5. **Endpoints.** `src/Noxyn.Api/Dojo/Endpoints/DojoEndpoints.cs`, the API list in the spec.
6. **UI.** `web/src/dojo/`: the `/dojo` page, the `g d` hotkey, the Today card, the Settings section (count, weekday map, My setup), check-in sheets, warning badges with the first-click confirm for `live-malware` and `untrusted-binary`, progress (ladders, 26-week heatmap, technique index, per-platform counts), and the Career tab (`/dojo/career`: browse, status, prep count, résumé copy). External links use `target="_blank" rel="noopener noreferrer"`. Use the existing design system and themes. Vitest tests from the spec.
7. **Verify in a browser** at desktop width and 360 px: generate a day, reroll, check in each status, promote a note, see a warning confirm, see the streak, and mark a Career item earned and copy the résumé text.
8. **Wrap up.** Tick only what passes in the spec and the roadmap (`docs/specs/noxyn.md`), update `README.md`, run the W5 review, show me the findings and wait for my fix or reject, then give me the W8 walkthrough.

Stop after step 8 and wait.

## Boundaries

- Noxyn never hosts challenges, checks flags, logs into platforms, scrapes, reuses cookies or calls platform APIs. No AI picks. It only links out.
- Keep Dojo code in `src/Noxyn.Api/Dojo/` and `web/src/dojo/`. Outside them, touch only the lines that wire it in (`Program.cs`, `NoxynDbContext.cs`, export, nav, hotkeys, Today, Settings).
- `DOJO` is not a semester course: keep it out of Today's per-course task lists, the course colour legend and Classroom (spec, Scope changes).

## Memory limit

This PC has 5.7 GB of RAM. Run web tests as `npm test --prefix web -- --maxWorkers=2`, run one check at a time, and do not start subagents in parallel.

## Commits

One change per commit, Conventional Commits, checks green before each (G6): `dotnet test`, `dotnet format --verify-no-changes`, `npm run lint --prefix web`, `npm test --prefix web -- --maxWorkers=2` (use `--maxWorkers=1` if a worker crashes from low memory), `npm run build --prefix web`, no tool attribution. If the subject needs "and", split it. Write your devlog entry in the main checkout's `docs/devlog.md` and never commit it.
