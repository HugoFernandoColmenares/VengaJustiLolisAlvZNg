# Architecture

**VengaJustiLolis Alv Z** (`vengajusti`) is the group's site for annual awards, ballots, admin posts, the forum, and the canon of La Grieta. It replaces two earlier static sites kept untouched under `legacy/`. The live site is Firebase Hosting: `https://vengajustilolisalvz.web.app/`. GitHub Pages redirects there.

This document describes the code as it is. The Spanish [guia-arquitectura.md](guia-arquitectura.md) remains the Firebase console checklist. [imagenes-supabase.md](imagenes-supabase.md) remains the image-upload note. [mcp-escritura.md](mcp-escritura.md) is the operational guide for agent writes.

## Stack

| Layer | Choice |
|---|---|
| UI | Angular 22, standalone components, signals, `resource()`, `@if` / `@for`, lazy routes, zoneless |
| Styles | Global tokens in `src/styles.scss`, component styles inlined in each `@Component` |
| Identity and data | Firebase Auth (Google) and Firestore on the Spark plan, behind the `Backend` interface |
| No credentials | `LocalBackend` persists a seeded database in `localStorage` (`vjl-demo-db-v2`) |
| Images | Browser-side WebP resize, then the Supabase Edge Function `vengajusti-upload`. Spark has no Firebase Storage |
| Tests | Vitest via `ng test` (app), `npm run test:mcp` (connector), `vitest.rules.config.ts` (Firestore rules, needs Java) and `npm run test:smoke` (production CSP) |
| Agent connector | `npm run mcp`: six read tools always on; write tools behind `MCP_WRITES_ENABLED=1` and an admin ID token |
| Hosting | Firebase Hosting serves `dist/vengajusti/browser` at `https://vengajustilolisalvz.web.app/`. GitHub Actions still builds and tests; Pages publishes a redirect |
| Node | 24. Angular 22 requires `^22.22.3`, `^24.15`, or `>=26` |

`src/environments/environment.ts` ships with an empty Firebase web config. `provideBackend()` loads `FirebaseBackend` only when `apiKey` is set, and that chunk is lazy (about 147 kB transferred). An empty key, which is the repo default and what `npm start` uses without `.env`, selects demo mode.

## Routes

Defined in `src/app/app.routes.ts`. The shell in `src/app/app.ts` links Inicio, Posts, Lore, Foro, and Entrar (or the nickname and Admin when signed in). `/admin` uses `staffGuard`. Authorization is the guard, backend methods, and Firestore rules.

| Path | Behavior |
|---|---|
| `/` | Home: hero, intro and winner cards from `site_config` / `awards_archive` |
| `/posts` | Paginated post list with search, tag filter, and a cards/table toggle |
| `/posts/:id` | Post body. A year with an `awards_archive` document and no live categories embeds the archive page. Any other contest year embeds `YearContest` |
| `/posts/premios-YYYY` | Stable contest post id. If the document is missing, `fallbackContestPost()` synthesizes one |
| `/votar` | Redirects to `/posts/premios-{environment.votingYear}` (2026) |
| `/premios` | Redirects to `/posts/premios-2025` |
| `/premios/:year` | Redirects to the contest post when `year` is four digits, otherwise `/posts` |
| `/lore` | Synopsis, gameplay, Ciudad Nueva McOndo. Reads `lore/world` |
| `/lore/elenco`, `/lore/grupos` | Cast and organized groups. `/personajes` redirects to `/lore/elenco` |
| `/foro`, `/foro/:boardId`, `/foro/:boardId/:threadId` | Forum index, board, and thread. Approved accounts only. Board lists paginate and can switch cards/table |
| `/cuenta` | Nickname, optional birthday, forum signature, organized group, and medals |
| `/admin` | Staff panel. Children: resumen, usuarios, blog, votaciones, archivo, lore, sitio, foro. Each list is a table; the form opens from row actions |
| `**` | Themed 404 |

Route titles are set on the route. A resolved post updates the document title from the post. Open Graph and the canonical URL live in `src/index.html`.

## Folder layout

```
src/app/
  app.ts, app.routes.ts, app.config.ts
  identity/              session port, pending-account, account roster, staff and role guards
  awards/                domain helpers, ballot, archive 2025, chart, winner slab, category form
  editorial/             posts, post detail, post form
  forum/                 forum pages and port
  site/                  site config, lore, and archive port plus fallbacks
  lore/                  lore page, cast/groups page, lore nav. Demo seeds from lore.data.ts
  medals/                medal model and scalable medal service
  media/                 image field, optimize, upload client
  pages/                 home, admin shell, admin modules
  shared/                table, card grid, pagination, filters, view toggle, medal rack, 404, fallbacks, alerts
  core/backend/          Backend intersection, models, Firebase and local implementations
src/environments/environment.ts
firestore.rules, firestore.indexes.json, firebase.json
supabase/functions/vengajusti-upload/
mcp/                     read.mjs, write.mjs, auth.mjs, firestore-rest.mjs, media.mjs
```

`shared/` holds the ink stamp, comic fills, page meta, data table, card grid, pagination, filters, view toggle, and medal rack. The admin shell chooses the signed-out card, the non-staff refusal, or the module nav plus a child route.

## Bounded contexts that the code implies

The code does not name contexts. The behavior separates into six:

1. **Identity.** Google or demo sign-in, `users/{uid}` with `pending | approved | rejected` and `role` `user | editor | admin`, and `admins/{uid}` which is console-managed and always treated as approved admin. The public name is `nickname` (1–40 characters, saved on `/cuenta`). `birthday` is optional `YYYY-MM-DD` and does not gate voting. `displayName` stays the Google name on the admin roster. A signed-in person with an empty nickname is sent to `/cuenta` once and cannot vote until they save one. Demo `signInDemo()` signs in Kevin as pending, Yohane as rejected, or Ralex as an approved member, each with a nickname. Kevin's birthday stays empty. Each button sets that status, so approving Kevin in the roster does not turn the pending button into a voter. Staff (`admin` or `editor`) can open `/admin`. Only admins approve users and edit votes.
2. **Awards.** A poll has title, description, year, start, end, status, and a questions array. Questions stay in `categories` and do not carry their own dates: voting is open only while the poll status is `open` and `now` is inside `opensAt` / `closesAt`. A category has `choiceMode` `single`, `multiple` or `text`, and is archived instead of deleted. New votes increment `tallies/{id}/counts/{nominee}` without reading the total. That total is readable only after the category closes. A text question stores the comment on the vote and a public copy in `tallies/{id}/comments/{uid}`, readable only after the question closes. The voter can sign with the account nickname or a random mote from `core/data/random-nicknames.ts`. The reusable `app-checker` lives in `shared`. A year with an `awards_archive` document and no live categories renders the archive page. Home winners and the 2025 post read that archive from the backend.
3. **Editorial.** Posts. The create form offers a template combobox: none by default, or `awards-results` (the 2025 results layout for a chosen year). A contest post is a post whose id is `premios-{year}` and whose `contestYear` is set. A results template keeps its own id so it does not replace the year's ballot. Creating that post replaces the previous body for that year. The admin form can also edit a post in place, including the contest year, and delete it after a second click. Editing a contest post shows the category form so an admin can change question type and dates. Categories work the same way: edit keeps the id, archive asks again on the row.
4. **Lore and site.** `site_config/main`, `lore/world`, `lore/cast`, and `awards_archive/{year}` hold the editable copy. Demo mode seeds those documents from `site-defaults.ts`. Public pages read the backend.
5. **Forum.** Boards, threads, posts, public profiles, and reports. Approved accounts read and write. Staff pin, lock, hide, and resolve reports. Only admins create boards or delete threads.
6. **Media.** Client optimization, then an Edge Function that checks a Firebase ID token and either `admins/{uid}` or an approved `users/{uid}` with role `admin` or `editor`. Demo mode disables the file input because there is no ID token.

## Domain model

Types in `src/app/core/backend/models.ts` are Firestore-shaped interfaces. `voteId()`, `slug()`, `canParticipate()`, and `contestYearFromId()` live in `src/app/awards/domain.ts`. Both backends import that file. The demo backend does not import the Firebase one.

| Collection | Document id | Writers |
|---|---|---|
| `admins/{uid}` | uid | Nobody from the client (`allow write: if false`) |
| `users/{uid}` | uid | The user may create only `pending`, including an empty `nickname`. The owner may later change only `nickname` and `birthday`. An admin may change `status`, `role`, `approvedAt`, `approvedBy` |
| `categories/{year}_{slug}` | year + slug | Admins. Optional `choiceMode` and `archived`. Dates live on the poll. The client stores `slug` and `id: null`, then reads `slug` back as `Category.id` |
| `votes/{year}_{categoryId}_{uid}` | composite | An approved user with a nickname, or an admin, once, while the category is open. `nominee` is a string, or `nominees` is a string list when the category is multiple. A text question stores `text` instead. No update or delete |
| `tallies/{year}_{categoryId}` | year + category | Legacy `counts` map, readable only when the category is closed. Clients no longer write it |
| `tallies/{id}/counts/{nominee}` | nominee name | Same transaction as the vote, `n` increments by one. Readable only when the category is closed |
| `posts/{id}` | auto id, or `premios-{year}` | Staff. Public read |
| `post_drafts/{draftId}` | `d-` + slug + hex | Admins only. MCP uploads land here until `publish_post_draft` |
| `site_config/main` | fixed | Admins |
| `lore/world`, `lore/cast` | fixed | Staff |
| `awards_archive/{year}` | year | Admins |
| `forum_boards/{id}` | slug | Admins write. Approved accounts read |
| `forum_threads/{id}`, `forum_posts/{id}` | auto | Approved accounts write their own. Staff moderate |
| `public_profiles/{uid}` | uid | The owner. Forum reads nickname, role, and optional `groupId` from here |
| `forum_reports/{id}` | auto | Approved accounts create. Staff resolve |
| `polls/{id}` | `premios-{year}` or custom | Admins write. Public read. Questions stay in `categories` |

`environment.votingYear` (2026) is the default year the admin UI edits. Historical results live in `awards_archive`.

Both backends build the chart with `tallyFrom`, so every nominee starts at zero. Firebase adds the legacy map and the per-nominee counters.

## Backend port

`Backend` in `src/app/core/backend/backend.ts` is the intersection of five ports: `IDENTITY`, `AWARDS`, `EDITORIAL`, `SITE`, and `FORUM`. One Firebase or demo object implements all five. The UI injects only the port it uses. `signInDemo` and `signInPending` stay optional on the identity port.

`provideBackend()` registers a `BackendHolder` that starts as `LocalBackend`, then `provideAppInitializer` replaces `holder.backend` before the first component injection. The five tokens read that object. Components do not import the Firebase SDK.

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
- `deploy.yml` publishes rules and indexes on `main` when `FIREBASE_SERVICE_ACCOUNT` is set. Without that secret the job fails. The manual `firebase deploy` remains available. `post_drafts` is admin-only; until those rules are published, the MCP draft tools fail with a clear message and never write into `posts`.
- `/admin` waits until the session is known. Anonymous visitors see the sign-in card. A signed-in non-staff account is sent to `/posts`. Writes still depend on the rules.
- `FirebaseBackend.setUserStatus` forces the in-memory session to `approved` when an admin updates their own user document, regardless of the status just written. Admins are already treated as approved via `admins/{uid}`, so the UI hides it.

Image upload verifies a Firebase ID token with Google's JWKS and then reads `admins/{uid}` with that token. The function is deployed with JWT verification off because the token is a Firebase token, not a Supabase token. Origins are allow-listed. Object paths are restricted to generated ids. That path is in good shape. It cannot be exercised in demo mode.

## Build and test

`npm test -- --watch=false` covers the local backend, image policy, the 2025 fragment URL, rejected versus pending copy, the hidden chart while a category is open, and the Google sign-in error copy. `npm run test:mcp` covers the read connector and the write tools with a mocked `fetch`. `npm run test:rules` covers the tally read, the nominee checks and `post_drafts`; it needs Java 21 or newer. If `java` on the PATH is older, `scripts/test-rules.mjs` looks for a newer JDK. `npm run test:smoke` reads the production `index.html`, checks that `script-src` allows the beasties hash and `https://apis.google.com`, and opens the served build in a headless browser to confirm `styles-*.css` is no longer `media="print"`.

The CSP in `src/index.html` keeps `script-src` without `'unsafe-inline'`. Production beasties injects one inline script that flips the global stylesheet from `media="print"` to `media="all"`; that script is allowed by hash. Google sign-in loads `apis.google.com`. If a failed popup happens, `/cuenta` and `/admin` show a `role="alert"` notice.

`npm run build` completes with an initial payload of about 331 kB raw / 94 kB transferred, and the Firebase chunk lazy. Fonts are self-hosted under `fonts/`. No budget error. The production base href is `/`.

## Local run

```bash
npm ci
npm start          # http://localhost:4200  (demo mode if environment.apiKey is empty)
npm test -- --watch=false
npm run build
```

Firebase against a real project needs `.env` and `npm run env:local`, then `git restore src/environments/environment.ts` before committing. Demo mode is enough to walk every public route without credentials.
