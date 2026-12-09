# M0 — Google Classroom API spike

## Goal

Answer one question before building on it: **can the owner's up.edu.ph Google account authorize a personal app to read Google Classroom?** The result is either working read-only JSON from real classes, or the exact block message and a chosen fallback.

## Why this comes first

The Classroom API itself is official and safe to use. The unknown is the school's Google Workspace policy: an admin can block "unconfigured third-party apps". In that case Google shows **"Access blocked: … admin_policy_enforced"** (or similar), and no code can work around it. Finding this out should take an afternoon at most (estimate). Finding it out after building M1–M3 would waste them.

## Safety

- Read-only scopes only, using the official API, and nothing is written to Classroom.
- The OAuth client secret lives in `dotnet user-secrets` and never in the repo. During the spike, `SaveTokens = true` keeps the tokens inside the ASP.NET Core auth cookie, which is encrypted and HttpOnly, so page JavaScript cannot read them. The spike has no React app, so P3 still holds. M3 moves tokens to server-side storage before the React app uses them.
- The app stays in Google's **Testing** mode with the owner as the only test user. Refresh tokens expire after 7 days in this mode, which is fine for a personal app.
- Workspace admins can see which apps a user has authorized. That visibility is normal and is not a violation.

## Scopes

| Scope | Reads |
|---|---|
| `https://www.googleapis.com/auth/classroom.courses.readonly` | Your classes |
| `https://www.googleapis.com/auth/classroom.coursework.me.readonly` | Assignments and your own submissions |
| `https://www.googleapis.com/auth/classroom.announcements.readonly` | Class stream announcements |
| `https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly` | Posted materials |

## Expected behaviors (checkable)

1. `dotnet run --project src/Noxyn.Spike` starts on `http://localhost:5080` (the port is pinned in `src/Noxyn.Spike/Properties/launchSettings.json`).
2. Visiting `/login` redirects to Google sign-in with exactly the four scopes above.
3. After consent with the up.edu.ph account, `/courses` returns JSON listing the owner's active Classroom courses (id, name, section).
4. `/courses/{id}/coursework` returns that course's coursework (title, due date, state).
5. If Google blocks consent, the error text is recorded verbatim in the devlog, and a fallback is chosen (below).
6. No secret, token or client JSON is tracked by git (`git status` and `git ls-files` show none).

## Fallbacks if the school blocks it

1. **Classroom's Google Calendar.** Classroom posts due dates to a per-class Google Calendar. Read it through the Calendar API with `calendar.readonly`, which may be blocked by the same policy. Or subscribe to the calendar's secret iCal address, if the admin allows it.
2. **Email notifications.** Classroom emails new posts. Parsing them is possible but out of scope unless chosen.
3. **Manual entry.** Tasks get typed in. M2 works without any integration.

## Out of scope

The real app structure (M1), the database, the React UI, storing tokens on disk, and the UVEC integration.

## Tasks

Owner (manual, in a browser):

- [ ] Install the .NET 10 SDK: `winget install Microsoft.DotNet.SDK.10`, then check with `dotnet --list-sdks`.
- [ ] In Google Cloud Console, create the project `noxyn-personal`.
- [ ] Enable the **Google Classroom API**.
- [ ] Set up the OAuth consent screen: user type **External**, status **Testing**, add the up.edu.ph address as a test user, add the four scopes.
- [ ] Create an OAuth client ID of type **Web application** with the redirect URI `http://localhost:5080/signin-google`.
- [ ] Store the client ID and secret: `dotnet user-secrets set "Google:ClientId" "…"` and `dotnet user-secrets set "Google:ClientSecret" "…"` (run inside `src/Noxyn.Spike` after the agent creates it).

Agent:

- [ ] Scaffold `src/Noxyn.Spike`: an ASP.NET Core minimal API with cookie auth, the Google OAuth handler and `SaveTokens = true`. Pin port 5080 in `launchSettings.json` and run `dotnet user-secrets init` so the owner's `user-secrets set` works.
  - `Microsoft.AspNetCore.Authentication.Google` is Microsoft's official handler for the Google OAuth code flow, so there is no hand-written token exchange.
  - `Google.Apis.Classroom.v1` is Google's official typed client for the Classroom REST API, so there are no hand-written HTTP calls or JSON models.
- [ ] Add the endpoints `/login`, `/courses` and `/courses/{id}/coursework`, calling `Google.Apis.Classroom.v1` with the user's access token.
- [ ] Owner runs the spike and signs in. Record the result (success, or the exact error) in the devlog and tick the roadmap.
- [ ] Decide: continue to M1 with Classroom sync, or switch M3 to a fallback.
