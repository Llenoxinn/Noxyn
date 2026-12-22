# Prompt: build the Noxyn redesign in code

Paste everything below the line into the other agent.

---

You are implementing the Noxyn UI redesign in the real app. The design is finished and approved. Your job is to make `web/` look and behave like the prototype, without losing any of the design and without breaking what already works.

## Read first, in this order

1. `AGENTS.md` at the repo root. It is the single source of rules (branches, commits, gates, devlog, reviews, no new packages, no pushing). Follow it exactly. It overrides anything below.
2. The prototype: `prototype/` at the repo root. Open `prototype/index.html` in a browser. **The prototype is the source of truth.** It is plain HTML, CSS and JS with sample data, and every screen and state is reachable in it.
3. The Figma file "Noxyn Redesign" (key `okoB9xfDEieiJWDwulzRfR`, page "Noxyn design", node `17:2`) holds the same screens as named frames ("Desktop / Area / State", "Phone / Area / State"). Use it to look around; it has the design-system sheets in all five themes and 10 key screens per theme, and a "Theme" variable collection (37 colours, one mode per theme, code names like `var(--bg)`). **Where Figma and the prototype disagree, the prototype wins.**
4. The existing app: `web/` (React, Vite, TypeScript, react-router, react-query) and `src/Noxyn.Api` (ASP.NET Core, .NET 10, EF Core, SQLite). Learn what exists before changing anything.

## Before you write code

- Ask Dexter which branch to start from. Open work: PR #6 (`feat/daily-use`) is not merged yet, and `feat/recurring-tasks` contains it plus recurring tasks. Recommend merging both into main first, then branching from the updated `origin/main` as AGENTS.md describes. Do not start until he answers.
- Make a gap list: for every prototype screen, write down what the real app already has (API and UI), what only needs a new look, and what is a new feature that needs backend work. Show Dexter the list, and get a yes before building anything on the backend. Expected new backend work includes:
  - The semester name (an optional new DB column, added only through an EF migration).
  - Files: binders, syllabus and reader.
  - Trace and code questions in Review.
  - Focus blocks.
  - The career map.
  - Settings items that do not exist yet.
- Do not copy the prototype's sample data into the app. Real data comes from the API.

## The prototype, file by file

| File | What it holds |
| --- | --- |
| `data.js` | Themes (`THEMES`), course colours (`LIGHTC`, `DARKC`), contrast helpers (`lumOf`, `ratio`, `inkOn`, `readable`, `setCourse`), sample data |
| `viz.js` | The drawings: week map, piles, belt, rack, coming-up bars, skyline, transit map. Each returns SVG from token names, so pages and posters share one drawing |
| `ui.js` | Sounds, time wheel, fuse button (Undo), fold button (Save), source stack, icons, `store` (localStorage with an `nx-` prefix) |
| `export.js` | The poster renderer (canvas to PNG, and a small PDF writer with no dependencies) |
| `code.js` | Code editor, syntax painting, the code runner and judge, and the question queue (`ASK`) |
| `app.js` | Theme switching, countdown walk, shell, nav, task rows, states, the main pages, new-task dialog, search, actions |
| `settings.js` | The Settings page (one long page whose menu follows the scroll), course editor, marks and tints, backups |
| `places.js` | Calendar, Review, Focus, Files, Career, Design system page (`#system`), controls (toggle, beads, chip, field, slip, menu) |
| `parts.js` | Component sheet (`#components`): every bigger part cut out of the real pages |
| `app.css` | All styles, desktop first, with breakpoints at 1180 px and 760 px |
| `fonts/` | `hubot.woff2`, `mona.woff2`, `jetbrains.woff2` |
| `fonts/README.md` | Where each font comes from and its licence |
| `tools/` | Check scripts, see `tools/README.md` and Verification |

Open `#system` and `#components` in all five themes. Together they list every token and component you have to build.

## Design rules that must survive the implementation

**Type**
- Hubot Sans at 75% width for headings, Mona Sans for body text.
- JetBrains Mono only inside the code editor and code snippets. No other monospace anywhere.
- No italic display serifs.
- Hubot's zero is borrowed from Mona with `unicode-range` (see the `@font-face` rules in `app.css`).
- Copy the woff2 files into `web/`. They are font files, not packages.

**Themes**
- The themes are System, Green, Dark, Midnight, Rose and Paper. System follows the OS: Green when light, Dark when dark. A saved `forest` theme maps to Dark.
- Paper's accent is UP maroon `#7b1f2e`.
- Use the token names from `THEMES` as CSS custom properties: `bg`, `surface`, `surface2`, `border`, `strong`, `faint`, `muted`, `text`, `accent`, `on`, `danger`, `warning`, `f0` to `f4`, `bar`, `bartext`, `pop`, `belt`, plus each course colour and its `on-<course>`.
- Components use tokens only, never hex literals.

**Accent**
- A custom accent recolours everything branded, through CSS colour mixing.
- `readable()` shifts an accent that is too pale or too dark until it passes.
- The accent never changes course colours, danger or warning.
- Settings keeps "Custom" and "Reset to theme default".

**Contrast** (Dexter's main complaint was text he could not read)
- Text must reach 4.5:1, or 3:1 when large, against `bg`, `surface` and `surface2`.
- Course colours must reach 3:1 against bg and surface. Text on a course colour uses `on-<course>`: white when white reaches 4.5, otherwise ink `#0b0d0c`.
- Never fade text with `opacity`.
- Disabled controls use the `faint` colour, never opacity.
- Measure every theme. Never assume.

**Courses**
- The courses are ARTS 1, MATH 10, CMSC 106, CMSC 127, CMSC 133, CMSC 141 and PE 2.
- Each has a pixel mark (`MARKS`), drawn only at 7, 14, 21, 28, 42, 84 or 119 px.
- ARTS 1 is a framed picture.
- Courses are fixed data (AGENTS.md P8).

**Navigation**
- On desktop the nav shows words only (Today, Tasks, Calendar, Study, Dojo) with section tabs under it.
- On phones it is a bottom tab bar with icons. Use the prototype's `tabIcon`, not a generic icon set.

**Look**
- No tinted-pill "AI slop" tags. Tags are plain words, and only "late" gets a flag.
- No generic toasts or menus. Messages are a "slip" printed from under the bar, and the menu is a drawer under the bar.
- Undo is always a real button.

**Motion**
- Browser-native only: CSS transitions, view transitions, Web Animations.
- Nothing longer than half a second, except the 5-second Undo fuse.
- The easing is `cubic-bezier(.23, 1, .32, 1)`.
- All motion is off under `prefers-reduced-motion` (`transition: none`, not a tiny duration).

**Sound**
- Off until the user turns it on. There are separate switches for actions, keyboard and focus bell. The keyboard click never records keys.

**Copy**
- Keep the prototype's wording, including empty states, errors and the 404. Plain words, no exclamation marks.

**Times**
- Asia/Manila.
- The semester is "2nd Semester, AY 2026-27", Tue 19 Jan to Tue 1 Jun 2027, 20 weeks.

## Order of work

1. **Foundations.** Fonts, tokens for all six themes, theme switching and storage, accent with `readable()`, course colours with on-colours, contrast helpers, reduced motion. Build a dev-only page that mirrors `#system` so it can be compared side by side.
2. **Shell.** Countdown walk (including the "29 days" semester-break version), top bar, desktop nav with section tabs, phone tab bar, menu drawer, search (Ctrl K), slip messages with Undo, keyboard shortcuts (g then a letter, n for a new task).
3. **Controls.** Button (one filled button per view), field (the line under it does the talking), toggle with the tick in the handle, bead radio, index-tab chip, tags, segmented control, checkbox, time wheel, fuse Undo, fold Save, task row with in-row actions.
4. **Pages, Today first.** Then Tasks (with Classroom, read-only), Calendar (week, day, month, inbox, drag with clash refusal, "Fit it in"), Study (Notes, Files, Review, Focus), Dojo (Practice, Career), Settings, Poster studio, and every state on `#states`.
5. **Phone layouts** for each page as you go, not at the end.

One page or component group per commit, with conventional commit messages, as AGENTS.md says.

## Verification for each step

- Screenshot the real app and the prototype at the same route, at 1440×900 and 390×844, in all five themes. Compare them yourself before calling a page done. `prototype/tools/sheet2.js` shows how (`node sheet2.js <route> <theme> [390]`).
- Run a contrast audit on the real app in all five themes on desktop and phone. `prototype/tools/contrast.js` is a working example (`node contrast.js [phone] <theme>`, plus `@route,route` to limit it). It walks every visible text node and composites the backgrounds and opacity underneath. Run one theme per process: two runs at once overload this PC and time out. Target: zero failing text. The only accepted exception is the time wheel's faded outer rows.
- `prototype/tools/test.js` lists the interactions that must keep working. Turn the relevant ones into real tests in `web/`.
- Before every commit, all gates from AGENTS.md must be green: `dotnet test`, `dotnet format --verify-no-changes`, `npm run lint --prefix web`, `npm test --prefix web -- --maxWorkers=2` and `npm run build --prefix web`.

## Known state of the design

- The full contrast audit of the prototype (every screen including `#system` and `#components`, 5 themes, desktop and phone) passes with zero failing text.
- The Figma page matches this prototype version.

## Do not

- Add npm or NuGet packages (no Tailwind, shadcn, GSAP or Motion).
- Push, open PRs or merge.
- Commit `prototype/`, `AGENTS.md`, `CLAUDE.md` or `docs/devlog.md`.
- Touch UVEC.
- Add Google scopes.
- Put secrets or tokens in the repo, logs or browser.

If a design detail is unclear, ask Dexter. Do not invent a new look.
