# Prototype checks

Browser scripts that drive `../index.html` with Playwright and Chrome. They need the Playwright CLI installed globally (`npm i -g @playwright/cli`), which is where they load `playwright-core` from; nothing is added to the app's packages. Screenshots go to `shots/` (ignored by git).

| Script | What it checks |
| --- | --- |
| `node test.js` | The interactions that must keep working: finishing and undoing tasks, drag with clash refusal, the new-task repeat dates, review cards, trace and code questions, focus states, posters, settings, phone layouts. Ends with `all passed`, or lists failures and exits with code 1. |
| `node contrast.js [phone] <theme> [@route,route]` | Every visible text on every screen against what is actually painted behind it, including opacity. Prints the kinds of text under 4.5:1 (3:1 for large text), and exits with code 1 if there are any or a page fails to load. Run one theme per process; two at once overload a 6 GB PC. |
| `node sheet2.js <route> <theme> [390]` | A full-page screenshot of one route in one theme, split into columns in `shots/`. |
| `node themes.js` | Eight pages in the five themes on one contact sheet. |
