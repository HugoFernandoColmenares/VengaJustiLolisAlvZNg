# Architecture

**VengaJustiLolis Alv Z** (`vengajusti`) is the group's site for annual awards, one-person-one-vote ballots, admin posts, and the static canon of La Grieta. It replaces two earlier static sites kept untouched under `legacy/`. The live site is GitHub Pages: `https://hugofernandocolmenares.github.io/VengaJustiLolisAlvZNg/`.

This document describes the code as it is. The Spanish [guia-arquitectura.md](guia-arquitectura.md) remains the Firebase console checklist. [imagenes-supabase.md](imagenes-supabase.md) remains the image-upload note. [mcp-escritura.md](mcp-escritura.md) is the operational guide for agent writes.

## Stack

| Layer | Choice |
|---|---|
| UI | Angular 22, standalone components, signals, `resource()`, `@if` / `@for`, lazy routes, zoneless |
| Styles | Global tokens in `src/styles.scss`, component styles inlined in each `@Component` |
| Identity and data | Firebase Auth (Google) and Firestore on the Spark plan, behind the `Backend` interface |
| No credentials | `LocalBackend` persists a seeded database in `localStorage` (`vjl-demo-db-v1`) |
| Images | Browser-side WebP resize, then the Supabase Edge Function `vengajusti-upload`. Spark has no Firebase Storage |
| Tests | Vitest via `ng test` (app), `npm run test:mcp` (connector), `vitest.rules.config.ts` (Firestore rules, needs Java) and `npm run test:smoke` (production CSP) |
| Agent connector | `npm run mcp`: six read tools always on; write tools behind `MCP_WRITES_ENABLED=1` and an admin ID token |
| Hosting | GitHub Actions builds `dist/vengajusti/browser` and publishes GitHub Pages. `scripts/spa-404.mjs` adds `404.html` and `.nojekyll` |
| Node | 24. Angular 22 requires `^22.22.3`, `^24.15`, or `>=26` |

`src/environments/environment.ts` ships with an empty Firebase web config. `provideBackend()` loads `FirebaseBackend` only when `apiKey` is set, and that chunk is lazy (about 147 kB transferred). An empty key, which is the repo default and what `npm start` uses without `.env`, selects demo mode.

## Routes

Defined in `src/app/app.routes.ts`. The shell in `src/app/app.ts` links Inicio, Posts, Lore, and Elenco. `/admin` uses `adminGuard`. Authorization is the guard, backend methods, and Firestore rules.

| Path | Behavior |
|---|---|
| `/` | Home: hero, 2025 intro, winner cards |
| `/posts` | Post list, newest first |
| `/posts/:id` | Post body. `contestYear === 2025` embeds the static awards page. Any other contest year embeds `YearContest` |
| `/posts/premios-YYYY` | Stable contest post id. If the document is missing, `fallbackContestPost()` synthesizes one |
| `/votar` | Redirects to `/posts/premios-{environment.votingYear}` (2026) |
| `/premios` | Redirects to `/posts/premios-2025` |
| `/premios/:year` | Redirects to the contest post when `year` is four digits, otherwise `/posts` |
| `/lore` | Static synopsis, gameplay, Ciudad Nueva McOndo |
| `/personajes` | Cast and factions. Linked from the header |
| `/cuenta` | Nickname (required to vote) and optional birthday |
| `/admin` | Sign-in gate, then user approval, post form, category form. `adminGuard` sends non-admins to `/posts` |
| `**` | Themed 404 |

Route titles are set on the route. A resolved post updates the document title from the post. Open Graph and the canonical URL live in `src/index.html`.

## Folder layout

```
src/app/
  app.ts, app.routes.ts, app.config.ts
  identity/              session port, pending-account, account roster, admin guard
  awards/                domain helpers, ballot, archive 2025, chart, winner slab, category form
  editorial/             posts, post detail, post form
  lore/                  lore page, cast page, lore.data.ts
  media/                 image field, optimize, upload client
  pages/                 home, admin shell, not-found
  core/backend/          Backend intersection, models, Firebase and local implementations
src/environments/environment.ts
firestore.rules, firestore.indexes.json, firebase.json
supabase/functions/vengajusti-upload/
mcp/                     read.mjs, write.mjs, auth.mjs, firestore-rest.mjs, media.mjs
```

`shared/` no longer holds domain UI. The admin route only chooses the signed-out card, the non-admin refusal, or the three job components.

## Bounded contexts that the code implies

The code does not name contexts. The behavior separates into five:

1. **Identity.** Google or demo sign-in, `users/{uid}` with `pending | approved | rejected`, and `admins/{uid}` which is console-managed and always treated as approved. The public name is `nickname` (1–40 characters, saved on `/cuenta`). `birthday` is optional `YYYY-MM-DD` and does not gate voting. `displayName` stays the Google name on the admin roster. A signed-in person with an empty nickname is sent to `/cuenta` once and cannot vote until they save one. Demo `signInDemo()` signs in Kevin as pending, Yohane as rejected, or Ralex as an approved member, each with a nickname. Kevin's birthday stays empty. Each button sets that status, so approving Kevin in the roster does not turn the pending button into a voter.
2. **Awards.** A year has categories, nominees, one vote per user per category, and a tally. New votes increment `tallies/{id}/counts/{nominee}` without reading the total. That total is readable only after the category closes. 2025 stays an archive in `awards/`: `YearContest` renders `Awards2025Page` when that year has no live categories, and the home winners read the same `AWARDS_2025` list.
3. **Editorial.** Posts. A contest post is a post whose id is `premios-{year}` and whose `contestYear` is set. Creating that post replaces the previous body for that year. The admin form can also edit a post in place and delete it after a second click. Categories work the same way: edit keeps the id, delete asks again on the row.
4. **Lore.** Immutable copy and cast in `lore.data.ts`. Not a Firestore collection, on purpose: the Spanish architecture guide treats it as canon, not a CMS.
5. **Media.** Client optimization, then an Edge Function that checks a Firebase ID token and the `admins/{uid}` document. Demo mode disables the file input because there is no ID token.

## Domain model

Types in `src/app/core/backend/models.ts` are Firestore-shaped interfaces. `voteId()`, `slug()`, `canParticipate()`, and `contestYearFromId()` live in `src/app/awards/domain.ts`. Both backends import that file. The demo backend does not import the Firebase one.

| Collection | Document id | Writers |
|---|---|---|
| `admins/{uid}` | uid | Nobody from the client (`allow write: if false`) |
| `users/{uid}` | uid | The user may create only `pending`, including an empty `nickname`. The owner may later change only `nickname` and `birthday`. An admin may change `status`, `approvedAt`, `approvedBy` |
| `categories/{year}_{slug}` | year + slug | Admins. The client stores `slug` and `id: null`, then reads `slug` back as `Category.id` |
| `votes/{year}_{categoryId}_{uid}` | composite | An approved user with a nickname, or an admin, once, while the category is open and the nominee is in the list. No update or delete |
| `tallies/{year}_{categoryId}` | year + category | Legacy `counts` map, readable only when the category is closed. Clients no longer write it |
| `tallies/{id}/counts/{nominee}` | nominee name | Same transaction as the vote, `n` increments by one. Readable only when the category is closed |
| `posts/{id}` | auto id, or `premios-{year}` | Admins. Public read |
| `post_drafts/{draftId}` | `d-` + slug + hex | Admins only. MCP uploads land here until `publish_post_draft` |

`environment.votingYear` (2026) is the only open year the admin UI edits. Historical 2025 results never round-trip through Firestore.

Both backends build the chart with `tallyFrom`, so every nominee starts at zero. Firebase adds the legacy map and the per-nominee counters.

## Backend port

`Backend` in `src/app/core/backend/backend.ts` is the intersection of three ports: `IDENTITY`, `AWARDS`, and `EDITORIAL`. One Firebase or demo object implements all three. The UI injects only the port it uses. `signInDemo` and `signInPending` stay optional on the identity port.

`provideBackend()` registers a `BackendHolder` that starts as `LocalBackend`, then `provideAppInitializer` replaces `holder.backend` before the first component injection. The three tokens read that object. Components do not import the Firebase SDK.

## Typing posture

`tsconfig.json` enables `strict` (including `strictNullChecks` and `noImplicitAny`) plus `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, and `noFallthroughCasesInSwitch`.

`angularCompilerOptions` enables `strictTemplates`, `strictInputTypes`, `strictInjectionParameters`, and `strictInputAccessModifiers`.

Firestore snapshots go through parsers (`asAccount`, `asCategory`, `asPost`) instead of `as` casts of the whole document. Catch clauses are `unknown`.

## Security posture

`firestore.rules` is the real authorization boundary, and `firestore.rules.spec.ts` covers the important write cases: a user cannot self-approve, non-admins cannot write posts, categories or drafts, a vote is unique, closed categories and unknown nominees are rejected, and a tally cannot be invented without a vote.

What Phase 2 closed, and what is still open:

- Tally reads require the matching category to be closed. A vote increments `tallies/{id}/counts/{nominee}` and does not read the total.
- Category writes require string nominees (max 30, 80 characters, no `.` `/` `*` `[` `]` `~`), a boolean `open`, an integer `order`, and an image that is absent or an https URL on the Supabase public prefix. The admin form disables save and explains why.
- Post `update` for an admin still has no field checks. Create does, and the form sets `maxlength` 20000 on the body.
- `deploy.yml` publishes rules and indexes on `main` when `FIREBASE_SERVICE_ACCOUNT` is set. Without that secret the job skips and the manual `firebase deploy` remains the production step. `post_drafts` is admin-only; until those rules are published, the MCP draft tools fail with a clear message and never write into `posts`.
- `/admin` waits until the session is known. Anonymous visitors see the sign-in card. A signed-in non-admin is sent to `/posts`. Writes still depend on the rules.
- `FirebaseBackend.setUserStatus` forces the in-memory session to `approved` when an admin updates their own user document, regardless of the status just written. Admins are already treated as approved via `admins/{uid}`, so the UI hides it.

Image upload verifies a Firebase ID token with Google's JWKS and then reads `admins/{uid}` with that token. The function is deployed with JWT verification off because the token is a Firebase token, not a Supabase token. Origins are allow-listed. Object paths are restricted to generated ids. That path is in good shape. It cannot be exercised in demo mode.

## Build and test

`npm test -- --watch=false` covers the local backend, image policy, the 2025 fragment URL, rejected versus pending copy, the hidden chart while a category is open, and the Google sign-in error copy. `npm run test:mcp` covers the read connector and the write tools with a mocked `fetch`. `npm run test:rules` covers the tally read, the nominee checks and `post_drafts`; it needs Java 21 or newer. If `java` on the PATH is older, `scripts/test-rules.mjs` looks for a newer JDK. `npm run test:smoke` reads the production `index.html`, checks that `script-src` allows the beasties hash and `https://apis.google.com`, and opens the served build in a headless browser to confirm `styles-*.css` is no longer `media="print"`.

The CSP in `src/index.html` keeps `script-src` without `'unsafe-inline'`. Production beasties injects one inline script that flips the global stylesheet from `media="print"` to `media="all"`; that script is allowed by hash. Google sign-in loads `apis.google.com`. If a failed popup happens, `/cuenta` and `/admin` show a `role="alert"` notice.

`npm run build` completes with an initial payload of about 309 kB raw / 87 kB transferred, and the Firebase chunk lazy. No budget error. The production base href is `/VengaJustiLolisAlvZNg/`.

## Local run

```bash
npm ci
npm start          # http://localhost:4200  (demo mode if environment.apiKey is empty)
npm test -- --watch=false
npm run build
```

Firebase against a real project needs `.env` and `npm run env:local`, then `git restore src/environments/environment.ts` before committing. Demo mode is enough to walk every public route without credentials.
