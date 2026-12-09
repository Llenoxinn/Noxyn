# Noxyn inspiration research

Researched 2026-12-08 via web search of public pages only. Search snippets, not full-page reads, back most claims. Anything marked (unverified) comes from a single developer-written listing or blog.

## 1. Summary

Student planners (MyStudyLife, myHomework) win on a timetable plus due-date model and lose on reliability and clutter. General task apps (Todoist, Things, TickTick) set the bar for quick-add, a calm Today view and overdue handling, and they draw the most complaints about nagging overdue lists and notifications. Note and recall tools (Obsidian, RemNote) show that flashcards belong inside notes as plain-text markers. Calendar and planner tools (Structured, Notion Calendar) show tasks and events on one timeline with an unscheduled inbox. Linear shows keyboard-first creation. Noxyn's strongest niche is a quiet, local-only, per-course hub where tasks, class schedule, notes and review tools share one data model. The patterns below are small and need no new backend.

## 2. Products studied

| Product | Relevant strengths | Link |
|---|---|---|
| MyStudyLife | Class timetable plus tasks and exams in one planner; free tier. Reliability complaints after a redesign (blog, unverified) | [App Store](https://apps.apple.com/us/app/-/id910639339), [review blog](https://www.coursesync.biz/post/mystudylife-reviews-is-it-good-free-and-worth-using-in-2026) |
| myHomework | Simple homework-by-class model; praised for helping with executive-function difficulty. Aggregator lists "late assignments" complaints (low reliability) | [Common Sense](https://www.commonsensemedia.org/app-reviews/myhomework-student-planner), [reviews](https://justuseapp.com/en/app/303490844/myhomework-student-planner/reviews) |
| Todoist | Quick Add parses dates and recurrence from the title; `every` vs `every!` (from the due date vs from completion) | [Dates help](https://todoist.com/help/articles/205325931), [Recurring](https://todoist.com/help/articles/introduction-to-recurring-dates) |
| Things 3 | Today view with a "This Evening" section; Upcoming agenda combining to-dos, deadlines and events; shortcuts such as Cmd-2 / Cmd-3 | [App Store](https://apps.apple.com/us/app/id904237743) |
| TickTick | Fewer low-priority nags; a student reviewer calls it a must-have | [Capterra](https://www.capterra.com/p/170641/TickTick/reviews/), [Android Authority](https://www.androidauthority.com/keep-coming-back-to-ticktick-3719344/) |
| Structured | One timeline for events and tasks; Inbox for unscheduled items; "Replan" for missed tasks. Reviewers say calendar import adds clutter | [App Store](https://apps.apple.com/app/structured-daily-planner/id1499198946) |
| Notion Calendar (ex-Cron) | Fast calendar UI that brings Notion data into the calendar | [Notion](https://www.notion.com/blog/introducing-notion-calendar) |
| Linear | `C` opens the create-issue modal; Cmd/Ctrl+K command bar | [Docs](https://linear.app/docs/creating-issues) |
| Obsidian Spaced Repetition | Flashcards written in notes with `::` single-line syntax; SM-2 scheduling (FSRS status unclear) | [GitHub](https://github.com/st3v3nmw/obsidian-spaced-repetition) |
| Obsidian "Space Flashcards" | Q:/A: syntax inside notes | [Plugin page](https://community.obsidian.md/plugins/space) (syntax per search summary, unverified) |
| RemNote | Flashcards inline in notes (`Question == Answer`); Anki import. Vendor claims | [RemNote](https://www.remnote.com/feature/flashcards-in-your-notes) |
| Anki | Active recall plus spaced repetition (separate card store) | [Wikipedia](https://en.wikipedia.org/wiki/Anki) |
| Tasks for Canvas (extension) | Weekly to-do panel on the LMS dashboard with progress; developer claims | [Chrome Store](https://chrome.google.com/webstore/detail/tasks-for-canvas/kabafodfnabokkkddjbnkgbcbmipdlmb) |
| Synchro / Activify (extensions) | Deadline-proximity colour coding; aggregates Classroom, Canvas, Schoology. Developer claims, unverified | [Synchro](https://chromewebstore.google.com/detail/synchro-productivity-mana/gcfbppmhmopmakhclakgnlpobjedkjhe), [Activify](https://chromewebstore.google.com/detail/activify-%E2%80%93-student-planne/nbocoaebfdcibmmjjbkmedpmdaekcmla) |
| learnarc (OSS) | React, TS and Tailwind homework/revision tracker with categories, Kanban and calendar. I did not check its licence or activity | [GitHub](https://github.com/ossUser-Swift/learnarc) |
| NUSPlanner (OSS) | React planner using react-big-calendar and Chart.js progress charts (not checked for activity) | [GitHub](https://github.com/OngMinXian/NUSPlanner) |

## 3. Patterns to adopt now

| # | Pattern | Screen | Why / source | Size |
|---|---|---|---|---|
| 1 | Natural-language quick-add: "lab 4 fri 5pm #cs201". Parse the date with [chrono-node](https://www.npmjs.com/package/chrono-node), parse `#course`, and show the parsed chips live before saving. | Tasks, Today | Todoist parses dates from the title ([help](https://todoist.com/help/articles/205325931)). Keeps creation to one field. | M |
| 2 | Global quick-add on `C` or Ctrl+K, plus a command palette that jumps to any course, note or tool. | Today, all | Linear uses `C` and Cmd+K ([docs](https://linear.app/docs/creating-issues)). | M |
| 3 | Today with "Overdue", "Due today", "This evening" and "Unscheduled" sections, capped to a handful of rows with "show more". | Today | Things Today/This Evening ([App Store](https://apps.apple.com/us/app/id904237743)). | S |
| 4 | Overdue triage: a single "Reschedule all to..." bar plus per-item Done, Tomorrow, Drop. No red wall of text. | Today, Tasks | Reviewers push overdue items to next week just to stop seeing them ([Medium](https://medium.com/jeff-eisley/review-todoist-6134b43b530b)). Structured's Replan is similar ([App Store](https://apps.apple.com/app/structured-daily-planner/id1499198946)). | S |
| 5 | "Next class" countdown card ("CS201 in 42 min, Room B3") fed from the weekly schedule. | Today, Course page | MyStudyLife's timetable-centred model ([App Store](https://apps.apple.com/us/app/-/id910639339)). | S |
| 6 | Workload heatmap: a week or month strip with per-day load (tasks plus class hours). Show the proximity colour with a text label too, not colour alone. | Calendar, Today | Synchro's colour-by-deadline idea (developer claim); a heatmap is my extension, not a verified feature of any product. | M |
| 7 | Tasks and events on one day timeline with an unscheduled inbox column to drag from (time-blocking). | Calendar | Structured's Inbox-to-timeline ([App Store](https://apps.apple.com/app/structured-daily-planner/id1499198946)). | L |
| 8 | Flashcards from `Q:` / `A:` lines (or `::`) in notes, with a simple Leitner or SM-2 box and a "due cards" count on Today. | Notes, Course page | Obsidian SR and RemNote keep cards inline with notes ([GitHub](https://github.com/st3v3nmw/obsidian-spaced-repetition), [RemNote](https://www.remnote.com/feature/flashcards-in-your-notes)). Fits your existing review mode. | M |
| 9 | Note backlinks: `[[Other note]]` links and a "linked from" panel. Add `[[Course#heading]]` later. | Notes | Core Obsidian behaviour (general knowledge; I did not fetch a source for this). | M |
| 10 | Per-course page as the hub: next class, open tasks, exam dates, recent notes, tool shortcuts, and course colour. | Course page | Per-class grouping is the core model in myHomework and MyStudyLife. | S |
| 11 | Keyboard shortcuts for views (`g t` Today, `g c` Calendar), listed in a "?" sheet. | All, Settings | Things uses Cmd-2 / Cmd-3 for views; Linear has a shortcuts help sheet ([changelog](https://linear.app/changelog/2021-03-25-keyboard-shortcuts-help)). | S |
| 12 | Classroom placeholder shows a read-only list with a "Not connected" empty state and a manual "pin as task" action. | Classroom | Activify and Classroom Plus exist because users want one combined list (developer claims). | S |

Apps launcher and Tools need no new pattern. Keep them as quiet link grids, and show last-opened order on Apps.

## 4. Patterns to consider later (need integrations or backends)

- Real Google Classroom import (OAuth, polling) and iCal import/export for the calendar.
- AI day planning or auto-generated flashcards (Structured and RemNote both offer AI features; privacy and cost trade-offs).
- Spaced-repetition scheduling with FSRS rather than Leitner (Obsidian plugin status is unclear in the sources I found).
- Notifications or email digests. A daily summary is a safer default than per-task alerts.
- Two-way sync with Apple or Google Calendar (a Structured reviewer asked for the second direction).
- Mobile or PWA offline use and widgets.

## 5. Anti-patterns to avoid

- Notification overload. Reviewers describe daily overdue digests and irrelevant alerts that push them away from the app ([Android Authority](https://www.androidauthority.com/keep-coming-back-to-ticktick-3719344/), [Capterra](https://www.capterra.com/p/170641/TickTick/reviews/)). Default to no push, with opt-in summaries.
- A growing overdue pile that the user has to re-date one by one ([Medium](https://medium.com/jeff-eisley/review-todoist-6134b43b530b)). Use bulk triage (pattern 4).
- Too many fields on task creation. Todoist and Linear both keep the first step to one line (my reading of their docs). Hide course, priority and notes behind optional chips.
- Importing everything. A Structured reviewer says calendar import adds clutter ([App Store](https://apps.apple.com/app/structured-daily-planner/id1499198946)). Keep Classroom opt-in and per course.
- Stability regressions after redesigns. MyStudyLife's drop in reliability is a single blog's claim (unverified), but it is a fair warning. Use SQLite migrations, export to JSON/Markdown and backups from Settings.
- Paywalling basic calendar views (a complaint about Structured). Not an issue for a local app, but do not hide the month view behind settings.
- Colour-only urgency. Pair colour with text and an icon for accessibility.
