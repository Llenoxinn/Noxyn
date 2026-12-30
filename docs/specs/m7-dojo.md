# M7: Dojo, the daily CTF check-in

## Goal

A daily habit for leveling up in security, alongside the semester. Each morning Noxyn recommends a small set of **external** challenges, lessons and writeups (picoGym, PortSwigger, OverTheWire, pwn.college, crackmes.one, CyberDefenders, Root-Me and others). The owner opens the site, does the work there, then checks in with a short reflection. Noxyn **never hosts challenges, checks flags, logs into platforms or reuses session cookies**. It only links out.

Focus: forensics, web, pwn and reversing (to build), plus stego and OSINT (already strong, kept warm).

Decided in a grilling session on 2026-12-19. Spec and catalog are written first; the code is built after the catalog batches (M3 merged on 2026-12-20). It touches courses, notes, Today, Settings and migrations.

## Scope changes this milestone makes

- `docs/specs/noxyn.md`: the Goal mentions Dojo and the milestone list has M7 (done with this spec).
- P8 (in the local-only `AGENTS.md`, edited when coding starts): "The 7 semester courses **plus the `DOJO` practice area** are seeded in code." `DOJO` is excluded from semester counts (Today's per-course task lists, course color legend, Classroom).
- No AI: the recommender is plain rules. "AI features" stays out of scope.

## Boundaries

- Backend: `src/Noxyn.Api/Dojo/` (domain, selector, endpoints in `Endpoints/DojoEndpoints.cs`). Tables are prefixed `Dojo`.
- Web: `web/src/dojo/` (page, Today card, settings section, lib).
- Catalog: JSON files in `src/Noxyn.Api/Dojo/Catalog/<category>.json`, read at startup and upserted by `id` (P5 style: re-seeding updates, never duplicates; user-added items have `source = "user"` and are never overwritten).

## Catalog item

```ts
interface DojoItem {
  id: string;                 // stable slug, e.g. "ps-sqli-hidden-data"
  kind: 'challenge' | 'lesson' | 'writeup' | 'setup';
  category: 'web' | 'forensics' | 'pwn' | 'reversing' | 'stego' | 'osint';
  platform: string;           // "portswigger", "overthewire", "picogym", ...
  title: string;
  url: string;
  rung: number;               // ladder order within category+kind; setup items use rung 0
  difficulty: 1 | 2 | 3 | 4 | 5;
  estMinutes: number;
  requires: string[];         // "account:portswigger", "linux", "gdb", "ghidra", "wireshark", "vm", "burp", "docker"
  learn: string;              // one line: the technique this teaches
  warnings?: Warning[];       // shown before the link opens (see Warnings)
  writeupUrl?: string;        // known solution, unlocked by the two-strikes rule
  forItem?: string;           // writeups: the challenge id they solve, if any
  pairs?: string[];           // lessons: easy challenge ids that use the lesson (Learn mode)
  verified: 'verified' | 'manual'; // verified = fetched with title match, or listed on the platform's own public challenge list when the page needs a login (RingZer0's /challenges); manual = owner checks in browser
  checkedAt: string;          // ISO date of the last link check
  source: 'seed' | 'user';
}
```

## Warnings

```ts
type Warning = 'live-malware' | 'untrusted-binary' | 'large-download';
```

- **`live-malware`:** the download contains real malware (pcaps with payloads, maldocs, malware samples). The UI shows a red badge on the item, and the first click on its link opens a confirm dialog: "Contains live malware. Open it only inside your analysis VM, never on your Windows host. Archives usually use the password `infected`: do not extract them outside the VM." Ticking "don't show again for this item" is stored per item. Items with this warning also require the `vm` setup item.
- **`untrusted-binary`:** a program uploaded by a stranger (crackmes, competition archives). It is not known malware, but nobody has vetted it. The UI shows an orange badge and the same first-click confirm: "Untrusted binary. Run it only in your VM or WSL, never on your Windows host. Static analysis in Ghidra is safe; executing it is not." crackmes.one archives use the password `crackmes.one`.
- **`large-download`:** a memory or disk image, usually 1 GB or more. The UI shows an amber badge: "Large download. Check disk space; analysing it with 5.7 GB of RAM may need the VM closed or a smaller tool profile."
- All badges also appear on the Dojo page catalog browser and in check-in sheets. The selector never hides warned items; it only labels them.

Catalog size target: 50–70 each for web, forensics, pwn and reversing, about 20–40 challenges each for stego and OSINT, about 40 standalone writeups, plus 13 setup items. Researched in batches, one category per batch, each batch reviewed by the owner before it is committed.

## Daily flow

1. **Mode, chosen each morning** on the Today card (Solve preselected):
   - **Solve:** N challenges (Settings, 1–5, default 2) + 1 writeup.
   - **Learn:** 1 lesson + the lowest-difficulty unsolved challenge in its `pairs` (ties: lowest rung) + 1 writeup. Advanced lessons pair with harder challenges on purpose.
   - **Light:** 1 writeup.
2. Confirming generates the day's set, which is then **frozen** (refresh never rerolls). **One reroll per day** swaps a single item for the next eligible item for the same slot (the same rules as the original pick, excluding today's items).
3. **Category by weekday** (editable in Settings; today's category can be overridden on the card):
   - Mon web, Tue forensics, Wed pwn, Thu reversing.
   - Fri stego and OSINT, alternating weekly: even ISO weeks of 2026 are stego and odd ones OSINT, and the alternation then continues week by week across years (so 53-week years never repeat a category).
   - Any day whose category has no eligible item falls back to the Saturday rule.
   - Sat the weakest of the four focus categories: the lowest share of its `challenge` items solved (lessons, writeups and setup do not count); ties break in Mon–Thu order.
   - Sun review: resurfaced items and writeups only, no new challenges. If nothing is due, Light.
4. **Ladder pick:** the lowest-rung item in the category that is not solved, not skipped today (a skipped item is eligible again from the next Manila day), and whose `requires` are all ticked in "My setup". If every remaining item is blocked by setup, a setup item is offered instead: among the category's unsolved items, count each missing `requires` value that has a `setup-<value>` item (an item missing two values counts once for each), and offer the setup item with the highest count (ties: catalog order). If that setup item is itself blocked, offer its missing prerequisite instead, repeating until one is unblocked. Values with no setup item (`account:*`, `ssh`) are skipped; if only those are missing, the day shows which accounts or toggles to set up.
5. **Two-strikes rule:**
   - Strike 1: an item checked in as *attempted* resurfaces 3 Manila calendar days later (attempted Monday, back Thursday; on any weekday, ahead of new ladder items), with no writeup.
   - Strike 2: attempted again, so its `writeupUrl` unlocks and fills that day's writeup slot. If the item has no `writeupUrl`, a web search for `site:ctftime.org writeup <title>` is shown (CTFtime has no text-search URL of its own).
   - Otherwise the writeup slot takes the next unread standalone writeup in today's category, falling back to any category.
6. **Midnight (Asia/Manila):** untouched items go back to the ladder unchanged, with no penalty. Nothing rolls over.
7. Each item has a **"report dead link"** flag. Flagged items are skipped by the selector and listed on the Dojo page until fixed or removed.

## Check-in

- Status: `solved` | `attempted` | `skipped`.
- Solved and attempted require **"what I learned"** (1–280 chars) and **time spent** (minutes). Attempted also asks **"where I got stuck"**. Writeups ask **"the technique I'm stealing"**.
- **Promote to note:** creates a note in course `DOJO`, title `<platform>: <title>`, tags `dojo/<category>` and `platform/<platform>`, body from a template (link, category, what I tried, the solve, technique learned) pre-filled from the check-in.

## Streak and progress (`/dojo`)

- **Streak (lenient):** a Manila day counts if at least one item was checked in with its reflection. Light mode counts. A day with no such check-in resets the streak to 0 (no freezes). Today does not break the streak until it is over.
- **Ladder rungs** per category, e.g. "Pwn 7/40".
- **Heatmap** of check-in days (last 26 weeks).
- **Technique index:** every "what I learned" and "technique I'm stealing" line, searchable, filtered by category, linking back to its item.
- **Per-platform counts** of solved, attempted and stuck items, by each challenge or lesson's latest check-in: attempted = attempted once (waiting to resurface), stuck = attempted twice or more and still unsolved.

## Setup (Rung 0)

- Settings has a **"My setup"** checklist built from every `requires` value in the catalog. `account:*` values and `ssh` (built into Windows 11) are manual toggles. Every other value is ticked by its setup item, or manually. `linux` is ticked by the WSL2 item.
- Rung 0 `setup` items: an analysis VM (`vm`, for live malware and untrusted binaries), WSL2 Ubuntu (`linux`), gdb + pwndbg, pwntools, Python 3, Ghidra, x64dbg, Wireshark, Suricata, Volatility 3, Burp Suite Community, CyberChef, Docker. A setup item's id is `setup-<value>` (for example `setup-gdb`), and checking it in as solved ticks that checklist entry.

## Career (`/dojo/career`)

A tab inside Dojo for certifications, courses and competitions across four tracks: offensive security, defensive security and forensics, networking, and AI engineering (including agentic development). It is a planning and résumé tool, not part of the daily set: the Today card and the selector never use it.

```ts
interface CareerItem {
  id: string;
  kind: 'cert' | 'course' | 'competition'; // cert = gives a credential; course = learning only; competition = an event or event index
  track: 'offensive' | 'defensive' | 'networking' | 'ai';
  provider: string;
  title: string;
  url: string;
  level: 'starter' | 'intermediate' | 'advanced';
  cost: 'free' | 'free-coursera' | 'paid'; // free-coursera = free if the owner's university Coursera plan includes it
  costNote?: string;          // only facts read on the provider's page (e.g. "US$349 per exam attempt"); never a guessed price
  credential: 'exam' | 'badge' | 'certificate' | 'none';
  why: string;                // one line: what it is worth for CTFs or a résumé
  dojo?: DojoItem['category'][]; // Dojo categories whose practice counts as prep
  verified: 'verified' | 'manual'; // verified = the link loaded with a title match; manual = owner checks in browser
  checkedAt: string;
  source: 'seed' | 'user';
}
```

- Seed file: `src/Noxyn.Api/Dojo/Career/career.json`, upserted by `id` at startup like the catalog (user items are never overwritten). Reseeding never touches `CareerProgress`. Seed items missing from the file stay in the database, so progress on them survives. The API edits only `source = 'user'` items.
- **Status per item:** planned, in progress or earned; any status can change to any other, and every kind can be earned (a competition entered counts). Moving to in progress sets `startedOn` to today's Manila date if empty. Earned requires `earnedOn` (defaults to today's Manila date) and stores an optional credential URL (badge or certificate link). Moving back from earned clears `earnedOn` and keeps `startedOn`.
- **Browse:** filter by track, cost and level. Each card shows cost, credential type and the costNote.
- **Prep link:** an in-progress item with `dojo` categories shows how many Dojo `challenge` items it counts: distinct items whose latest check-in is *solved*, in those categories, with a check-in Manila date from `startedOn` through `earnedOn` (or today if not earned). Nothing else changes in the daily flow.
- **Résumé view:** earned items grouped by track in the order offensive, defensive, networking, AI, each group sorted by `earnedOn` newest first, as plain text with a copy button. One line per item: `Title, Provider (Mon YYYY), credentialUrl`, with the URL part left out when there is none.
- **Competitions:** listed like other items. Noxyn only links to event pages; it never reads dates from them.
- Data (same `AddDojo` migration): `CareerItems` and `CareerProgress { itemId, status, startedOn?, earnedOn?, credentialUrl?, updatedAt }`. Export includes both.
- API: `GET/POST/PUT /api/dojo/career/items`, `PUT /api/dojo/career/items/{id}/progress`, `GET /api/dojo/career/resume`.
- Tests: career catalog test (unique ids, unique urls, valid enums, `dojo` values are real categories); xUnit for the progress rules and the prep count; Vitest for the résumé text.

## Data (EF Core, one migration `AddDojo`)

- `DojoItems` (the catalog, as above; `requires` and `pairs` stored as JSON text).
- `DojoDays { date (Manila, unique), mode, category, rerollUsed, createdAt }`.
- `DojoDayItems { dayId, itemId, slot ('challenge'|'lesson'|'writeup'), order }`.
- `DojoCheckIns { id, itemId, date, status, learned?, stuck?, minutes?, noteId?, createdAt }`. An item's state is derived from its latest check-in.
- `DojoSettings` (single row): `challengeCount`, weekday map, setup checklist.
- `DojoDeadLinks { itemId, reportedAt }`.
- `GET /api/export` includes all Dojo tables.

## API

- `GET /api/dojo/today` returns the frozen day, or `{ pending: true, suggestedCategory }`.
- `POST /api/dojo/today` with `{ mode, category? }` creates the day (409 if it already exists).
- `POST /api/dojo/today/reroll` with `{ itemId }` swaps one item (409 after the first reroll).
- `POST /api/dojo/checkins` and `POST /api/dojo/checkins/{id}/promote`.
- `GET /api/dojo/stats` returns the streak, rungs, heatmap and platform counts. `GET /api/dojo/techniques?q=&category=` returns the technique index.
- `GET/POST/PUT /api/dojo/items`: browse the catalog and add or edit user items. `POST /api/dojo/items/{id}/dead-link` reports a dead link and `DELETE` on the same path clears it.
- `GET/PUT /api/dojo/settings`.

## UI

- Route `/dojo` (nav item "Dojo", shortcut `g d`, palette commands), plus a Today card and a Settings section. In Settings every tap saves at once; saves run in order, so the last tap wins.
- The Today card has the mode picker and category override, then the day's items with link-out buttons (`target="_blank" rel="noopener noreferrer"`), check-in sheets and the reroll button.

## Tests (written first)

- Catalog test: every `live-malware` item requires `vm`, every lesson has `pairs`, every `pairs` id is a challenge, ids are unique, rungs have no gaps per category and kind (setup items are all rung 0), and every `requires` value except `account:*` and `ssh` has a `setup-<value>` item.
- xUnit: the weekday map including the Friday alternation, the empty-category fallback and the Saturday weakest-pick, ladder order, the `requires` filter and setup fallback, the two-strikes timing (3 days, Manila midnight boundary), the frozen day and single reroll, the lenient streak across a missed day, catalog upsert idempotency, and promote-to-note output.
- Vitest: the check-in form validation and the mode picker.

## Tasks

- [x] Spec (this file).
- [x] Catalog batch: web (54 items, approved 2026-12-19).
- [x] Catalog batch: forensics (60 items, approved 2026-12-19).
- [x] Catalog batch: pwn (70 items, approved 2026-12-19).
- [x] Catalog batch: reversing (57 items, approved 2026-12-20).
- [x] Catalog batch: stego + OSINT (29 + 41 items, approved 2026-12-20).
- [x] Catalog batch: standalone writeups + Rung 0 setup (41 + 13 items, approved 2026-12-20).
- [x] Career batch: certifications, courses and competitions (45 items, approved 2026-12-20).
- [x] Code: seed `DOJO`, migration, selector, endpoints, UI, Career tab (2026-12-20; owner walkthrough pending).

## Out of scope

- Hosting challenges, checking flags, scraping or logging into any platform, reusing session cookies, or bypassing bot checks (Root-Me's included).
- Platform APIs (for example, Root-Me's API for progress sync): a possible later add-on.
- AI-picked recommendations.
