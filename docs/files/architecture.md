# Architecture

**VengaJustiLolis Alv Z** (`vengajusti`) is the group's site for annual awards, one-person-one-vote ballots, admin posts, and the static canon of La Grieta. It replaces two earlier static sites kept untouched under `legacy/`. The live site is GitHub Pages: `https://hugofernandocolmenares.github.io/VengaJustiLolisAlvZNg/`.

This document describes the code as it is. The Spanish [guia-arquitectura.md](guia-arquitectura.md) remains the Firebase console checklist. [imagenes-supabase.md](imagenes-supabase.md) remains the image-upload note. [auditoria.md](auditoria.md) and [mejoras.md](mejoras.md) describe the older static sites, not this review. Findings against the current app are in [audit.md](audit.md).

## Stack

| Layer | Choice |
|---|---|
| UI | Angular 22, standalone components, signals, `resource()`, `@if` / `@for`, lazy routes, zoneless |
| Styles | Global tokens in `src/styles.scss`, component styles inlined in each `@Component` |
| Identity and data | Firebase Auth (Google) and Firestore on the Spark plan, behind the `Backend` interface |
| No credentials | `LocalBackend` persists a seeded database in `localStorage` (`vjl-demo-db-v1`) |
| Images | Browser-side WebP resize, then the Supabase Edge Function `vengajusti-upload`. Spark has no Firebase Storage |
| Tests | Vitest via `ng test` (app) and `vitest.rules.config.ts` (Firestore rules, needs Java) |
| Hosting | GitHub Actions builds `dist/vengajusti/browser` and publishes GitHub Pages. `scripts/spa-404.mjs` adds `404.html` and `.nojekyll` |
| Node | 24. Angular 22 requires `^22.22.3`, `^24.15`, or `>=26` |

`src/environments/environment.ts` ships with an empty Firebase web config. `provideBackend()` loads `FirebaseBackend` only when `apiKey` is set, and that chunk is lazy (about 147 kB transferred). An empty key, which is the repo default and what `npm start` uses without `.env`, selects demo mode.

## Routes

Defined in `src/app/app.routes.ts`. The shell in `src/app/app.ts` only links Inicio, Posts, and Lore. There is no route guard. Authorization is a template check plus backend methods plus Firestore rules.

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
| `/personajes` | Cast and factions. Linked from Lore, not from the header |
| `/admin` | Sign-in gate, then user approval, post form, category form. Hidden unless `user.isAdmin` |
| `**` | Themed 404 |

Document titles are static strings on the route. Every post, including a missing id, uses "Post — VengaJustiLolis". Open Graph and the canonical URL live only in `src/index.html` and always describe the homepage.

## Folder layout

```
src/app/
  app.ts, app.routes.ts, app.config.ts
  pages/                 one file per screen: home, posts, post-detail, awards-2025,
                         lore, characters, admin, not-found
  shared/                bar-chart, image-field, pending-account, year-contest
  core/backend/          Backend interface, models, Firebase and local implementations
  core/data/             lore.data.ts, awards-2025.data.ts, image-optimize.data.ts
  core/services/media/   canvas optimize + Edge Function client
src/environments/environment.ts
firestore.rules, firestore.indexes.json, firebase.json
supabase/functions/vengajusti-upload/
```

There is no feature folder per domain. Pages, templates, and styles sit in one file each. `admin.ts` owns account approval, post creation, and category editing. `shared/year-contest.ts` is the voting workflow, not a cross-cutting widget.

### What `shared/` is doing today

| File | Actual responsibility | Belongs in `shared/`? |
|---|---|---|
| `bar-chart.ts` | Accessible bar list bound to `VoteResult` | No. It is an awards presentation component |
| `year-contest.ts` | Login, eligibility, ballot, tallies | No. It is the voting use case |
| `pending-account.ts` | Copy and sign-out for a blocked voter | No. It is identity UI |
| `image-field.ts` | Admin upload field | Borderline. Media UI used only by admin |

`core/` mixes three things: the persistence port (`backend/`), static canon (`data/lore.data.ts`, `data/awards-2025.data.ts`), and image policy (`data/image-optimize.data.ts`, `services/media/`). Domain rules such as `canParticipate`, `voteId`, and `contestYearFromId` live on the backend port rather than in a domain module.

## Bounded contexts that the code implies

The code does not name contexts. The behavior separates into five:

1. **Identity.** Google or demo sign-in, `users/{uid}` with `pending | approved | rejected`, and `admins/{uid}` which is console-managed and always treated as approved. Demo adds `signInPending()`, hardcoded to the Kevin account.
2. **Awards.** A year has categories, nominees, one vote per user per category, and a public tally document. 2025 does not use this model. It is a hardcoded `AwardCategoryResult[]` in `awards-2025.data.ts`, rendered by `Awards2025Page` whenever `contestYear === 2025`.
3. **Editorial.** Posts. A contest post is a post whose id is `premios-{year}` and whose `contestYear` is set. Creating that post replaces the previous body for that year. There is no edit or delete UI.
4. **Lore.** Immutable copy and cast in `lore.data.ts`. Not a Firestore collection, on purpose: the Spanish architecture guide treats it as canon, not a CMS.
5. **Media.** Client optimization, then an Edge Function that checks a Firebase ID token and the `admins/{uid}` document. Demo mode disables the file input because there is no ID token.

## Domain model

Types in `src/app/core/backend/models.ts` are Firestore-shaped interfaces. They are not aggregates. There are no value objects for year, slug, nominee, or vote id. `voteId()` and `slug()` are functions. `slug()` is exported from `local-backend.ts`, and `firebase-backend.ts` imports it from there.

| Collection | Document id | Writers |
|---|---|---|
| `admins/{uid}` | uid | Nobody from the client (`allow write: if false`) |
| `users/{uid}` | uid | The user may create only `pending`. An admin may change `status`, `approvedAt`, `approvedBy` |
| `categories/{year}_{slug}` | year + slug | Admins. The client stores `slug` and `id: null`, then reads `slug` back as `Category.id` |
| `votes/{year}_{categoryId}_{uid}` | composite | An approved user or admin, once, while the category is open and the nominee is in the list. No update or delete |
| `tallies/{year}_{categoryId}` | year + category | Same transaction as the vote, increment by one. **Read is public** |
| `posts/{id}` | auto id, or `premios-{year}` | Admins. Public read |

`environment.votingYear` (2026) is the only open year the admin UI edits. Historical 2025 results never round-trip through Firestore.

Vote counts in the two backends disagree. `LocalBackend.tally` starts every nominee at zero. `FirebaseBackend.tally` returns only keys present on the `counts` map, so zero-vote nominees disappear in production.

## Backend port

`Backend` in `src/app/core/backend/backend.ts` is one interface for sign-in, categories, votes, tallies, posts, and user administration. Both implementations satisfy it. `signInPending` is optional, so the Firebase implementation is not a full substitute for the demo one.

`provideBackend()` registers a `BackendHolder` that starts as `LocalBackend`, then `provideAppInitializer` replaces `holder.backend` before the first component injection. The `BACKEND` factory returns whatever object is on the holder at injection time. That works because the initializer finishes first. It is a timing assumption, not a stable binding.

Components inject `BACKEND` and do not import the Firebase SDK. That boundary is real and worth keeping.

## Typing posture

`tsconfig.json` enables `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, and `noFallthroughCasesInSwitch`. It does **not** enable `strict`, `strictNullChecks`, or `noImplicitAny`.

`angularCompilerOptions` enables `strictInjectionParameters` and `strictInputAccessModifiers`. It does not enable `strictTemplates` or `strictInputTypes`.

Templates use `backend.user()!` and `(e as Error)`. Firestore snapshots are cast with `as Omit<Category, 'id'>` and `as Record<string, number>`. A repo-wide search of `src/` finds no explicit `any`. The compiler would still accept new implicit `any` and unchecked nulls.

## Security posture

`firestore.rules` is the real authorization boundary, and `firestore.rules.spec.ts` covers the important write cases (10 tests): a user cannot self-approve, non-admins cannot write posts or categories, a vote is unique, closed categories and unknown nominees are rejected, and a tally cannot be invented without a vote.

Gaps in those rules, and in the client:

- `tallies` allows `read: if true` while a category is still open.
- Category writes check that `year` is an int, `title` is a string, and `nominees` is a list. They do not require string nominees, a boolean `open`, an https image, or a name that is a legal Firestore map key. A period in a nominee name (the form accepts `Dra. Arándanos`) is illegal inside a tally map key.
- Post `update` for an admin has no field checks. Create does.
- Rules and indexes are **not** deployed by `.github/workflows/deploy.yml` or `ci.yml`. Publishing them is a manual `firebase deploy`. CI runs the rules unit tests, but this machine has no Java runtime, so `npm run test:rules` was not executed during this review.
- The client admin page is not guarded. A signed-out visitor sees the demo login. A signed-in non-admin sees a refusal. Data writes still depend on the rules.
- `FirebaseBackend.setUserStatus` forces the in-memory session to `approved` when an admin updates their own user document, regardless of the status just written. Admins are already treated as approved via `admins/{uid}`, so the UI hides it.

Image upload verifies a Firebase ID token with Google's JWKS and then reads `admins/{uid}` with that token. The function is deployed with JWT verification off because the token is a Firebase token, not a Supabase token. Origins are allow-listed. Object paths are restricted to generated ids. That path is in good shape. It cannot be exercised in demo mode.

## Build and test

`npm test -- --watch=false` runs 15 tests in four files: local backend (6), upload policy (4), image optimize (3), awards data (2). No component, route, or accessibility test exists.

`npm run build` completes with an initial payload of about 296 kB raw / 84 kB transferred, and the Firebase chunk lazy. No budget error. The production base href is `/VengaJustiLolisAlvZNg/`.

## Local run

```bash
npm ci
npm start          # http://localhost:4200  (demo mode if environment.apiKey is empty)
npm test -- --watch=false
npm run build
```

Firebase against a real project needs `.env` and `npm run env:local`, then `git restore src/environments/environment.ts` before committing. This audit used demo mode so every route and role could be clicked without credentials.
