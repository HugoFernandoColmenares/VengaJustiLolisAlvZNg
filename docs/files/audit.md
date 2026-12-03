# Audit — VengaJustiLolis Alv Z

**Date:** 2 December 2026
**Build reviewed:** Angular 22 app in this repo, demo mode (`environment.firebase.apiKey` empty), `npm start` at `http://localhost:4200`.
**Scope:** Walk every route and role the demo can represent, then review the code for QA, domain structure, typing, and visual craft. Nothing in this review was implemented.

The app is the group's awards, voting, posts, and Grieta lore site. Demo mode already seeds posts, three 2026 categories (two open, one closed), and four accounts, so the walk did not need a stub beyond what `LocalBackend` ships. Real Google sign-in and image upload cannot run without Firebase credentials. The upload field correctly explains that and stays disabled ([admin-signed-in-desktop.png](../screenshots/admin-signed-in-desktop.png)).

**How to read the older docs.** [auditoria.md](auditoria.md) reviews the two legacy static sites. This file reviews the Angular app.

## What was exercised

| State | Result |
|---|---|
| Signed out | Home, posts, 2026 ballot (controls disabled), 2025 results, lore, cast, admin gate, 404, missing post, empty year `/posts/premios-2024` |
| Pending account | Pink banner, ballot disabled, "pendiente" card. Kevin, before approval |
| Rejected account | Same banner and the same "pendiente" heading, plus a second sentence that says the request was rejected |
| Approved non-admin | Kevin after approval. Ballot enabled. Vote for Feith Noir in Miembro del Año stuck and showed a partial tally |
| Admin | User list, approve/reject, new post "Bitácora de la Grieta", new category "Meme del Año" with a nominee whose name contains a period |
| Redirects | `/votar` landed on `/posts/premios-2026` |
| Viewports | 1440 px desktop and 390 px mobile. No horizontal overflow on the pages measured |
| Search | There is no search field on any route |

`npm test -- --watch=false`: 15 tests, 4 files, all passing.
`npm run build`: success. Initial transfer about 84 kB. Firebase chunk lazy, about 147 kB. No budget error.
`npm run test:rules`: not run here. The Firestore emulator needs Java, and this machine has no `java` on `PATH`. CI (`.github/workflows/ci.yml`) does run that suite.

## Severity counts

| Severity | Count | Themes |
|---|---|---|
| Critical | 1 | Live tallies are public during an open vote |
| High | 6 | Rejected-account copy, bare `#` links, calendar dates off by one, weak category rules, strict typing off, 2025 split from the voting model |
| Medium | 10 | Nav and search, contrast, title underline, sticky anchors, no route guard, rules not deployed by CI, no edit/delete, partial charts in production, dependency advisories, tests stop at pure functions |
| Low | 6 | Latent duplicate id, name spelling, demo button label, self-status assignment, emoji as icons, static social tags |

---

## Critical

### C1. Anyone can read live vote counts while a category is open

**Area:** QA, security, voting integrity

Firestore lets the world read every tally, with no check that the category is closed:

```99:99:firestore.rules
      allow read: if true;
```

The UI hides counts until you have voted or the category has closed (`src/app/shared/year-contest.ts`, the `@else if (d.mine[c.id])` branch around lines 51–52). That is a display choice. The project id is in `supabase/functions/vengajusti-upload/logic.ts` (`vengajustilolisalvz`). A client that talks to Firestore directly can read `tallies/{year}_{categoryId}` before voting. After a normal vote the page itself reveals the running count ([contest-voted-desktop.png](../screenshots/contest-voted-desktop.png), [contest-voted-mobile.png](../screenshots/contest-voted-mobile.png)).

Individual ballots are in better shape: `votes` are readable only by their owner, the id forces one vote per user per category per year, and `firestore.rules.spec.ts` rejects a second vote, a pending account, a closed category, and a tally written without a vote. The leak is the aggregate, not the ballot document.

---

## High

### H1. A rejected account is told it is still pending

**Area:** QA, copy

`src/app/app.ts` shows the pink banner whenever the user is not an admin and `status !== 'approved'` (lines 27–30). The text is always "Tu cuenta está pendiente de aprobación."

`src/app/shared/pending-account.ts` uses that same heading for every status (line 9). The rejected branch (lines 12–14) only adds a second paragraph.

Walked result, Kevin after an admin clicked Rechazar ([contest-rejected-desktop.png](../screenshots/contest-rejected-desktop.png)):

- Banner: pending.
- Card title: pending.
- Body: "Tu solicitud fue rechazada."

The pending state itself is clear ([contest-pending-viewport-desktop.png](../screenshots/contest-pending-viewport-desktop.png)). The bug is the rejected state reusing it.

### H2. 2025 jump links resolve to the homepage

**Area:** QA, routing

`src/app/pages/awards-2025.ts` line 13:

```html
<a class="btn" [href]="'#' + c.id" (click)="go($event, c.id)">
```

`src/index.html` sets `<base href="/">` (production build rewrites it to `/VengaJustiLolisAlvZNg/`). A bare `#miembro-del-ano` therefore resolves to `http://localhost:4200/#miembro-del-ano`, which is the home route. Confirmed in the DOM during the walk: `getAttribute('href')` was `#miembro-del-ano` and `a.href` was the origin plus that hash. The click handler calls `preventDefault`, so a primary click still scrolls. Open in a new tab, copy link, or a click that does not run the handler lands on the homepage. `app.ts` already documents this exact `<base href>` trap for the skip link and works around it. The awards page does not.

The same id collision exists across years: 2026 also has `miembro-del-ano` and `admin-del-ano`. A homepage hash cannot tell them apart.

### H3. Dates stored at UTC midnight render as the previous day in Colombia

**Area:** QA

The locale is `es-CO` (`src/app/app.config.ts`). `DatePipe` with `'longDate'` formats in that zone (UTC−5). Several timestamps are `Date.UTC(...)` at midnight, so they fall on the previous evening in Colombia.

| Source | Intended | Shown in the walk |
|---|---|---|
| `local-backend.ts` seed, `Date.UTC(2026, 10, 1)` (1 Nov 2026) | 2026 contest | "31 de octubre de 2026" ([posts-desktop.png](../screenshots/posts-desktop.png)) |
| Seed `Date.UTC(2026, 9, 1)` | 1 Oct 2026 demo post | "30 de septiembre de 2026" |
| Seed `Date.UTC(2025, 11, 20)` | 20 Dec 2025 | "19 de diciembre de 2025" |
| `fallbackContestPost` in `backend.ts` line 65, `Date.UTC(year, 0, 1)` | 1 Jan of that year | `/posts/premios-2024` showed "31 de diciembre de 2023" ([contest-empty-desktop.png](../screenshots/contest-empty-desktop.png)) |

A post created with `Date.now()` displayed the real local day ("2 de diciembre de 2026" on [post-created-desktop.png](../screenshots/post-created-desktop.png)). The bug is the UTC-midnight convention, not `DatePipe`.

### H4. Category rules and tally keys do not match names the form accepts

**Area:** QA, security

`firestore.rules` lines 71–76 allow an admin to write a category when `year` is an int, `title` is a string, `nominees` is a list, and the document id matches `year + '_' + slug`. They do not require:

- `nominees` to be a list of strings
- `open` to be a boolean
- `order` to be an int
- `image` to be an https URL (the client filters with `httpsImageUrl` on display, the rules do not)
- nominee names to be legal Firestore map keys

The admin form accepts any line of text. This walk saved a category whose first nominee was `Dra. Arándanos` (the name in `lore.data.ts`). Local tallies store that string in a JS object and survive. `FirebaseBackend.castVote` puts the nominee into `counts[nominee]` (`firebase-backend.ts` lines 82–84). Firestore rejects `.` inside a field path, so that ballot's tally update fails in production even though the category save succeeded.

`FirebaseBackend.tally` (lines 87–90) also returns only names that already have a count. `LocalBackend.tally` includes every nominee at zero. Production charts drop anyone who has not received a vote yet. The demo screenshots cannot show that production gap.

### H5. TypeScript and Angular templates are not in strict mode

**Area:** Architecture, typing

`tsconfig.json` lines 5–21 do not set `strict`, `strictNullChecks`, or `noImplicitAny`. `angularCompilerOptions` does not set `strictTemplates` or `strictInputTypes`.

What is on: `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `strictInjectionParameters`, `strictInputAccessModifiers`.

A search of `src/` finds no written `any`. The compiler would still accept a new one, and it does not check null the way the rest of the code assumes. Persistence code then casts through `as`:

- `firebase-backend.ts` line 54, `d.data() as Omit<Category, 'id'>`
- line 82, `as Record<string, number>`
- `admin.ts` lines 164, 186, 194, 207, `(e as Error).message`
- templates, `backend.user()!` in `admin.ts` and `year-contest.ts`

`JSON.parse` in `local-backend.ts` is trusted as `Partial<Db>` and patched field by field. That loader is defensive. The casts around Firestore are not.

### H6. 2025 is a second awards model, and voting UI lives under `shared/`

**Area:** DDD, SOLID, module structure

`post-detail.ts` lines 24–28 special-case `contestYear === 2025` into `Awards2025Page`, which reads `AWARDS_2025` from `core/data/awards-2025.data.ts`. Every other year uses `YearContest` and Firestore or the demo database. An admin cannot correct a 2025 result from `/admin`. The home winner grid (`home.ts`) also imports `AWARDS_2025` directly, so the homepage and the post can drift from each other only by editing source.

The voting use case is `src/app/shared/year-contest.ts`. `shared/pending-account.ts` is identity copy. `shared/bar-chart.ts` takes `VoteResult`. `shared/` is where feature code went because there is no awards module.

`firebase-backend.ts` line 9 imports `slug` from `local-backend.ts`. The production adapter depends on the demo module. `Backend` itself is one interface for identity, ballots, tallies, posts, and moderation (`backend.ts` lines 8–34), so a lore page and an admin form share a port neither one uses fully. `signInPending` is optional, which means the Firebase class is not a substitute for every method callers must probe.

Pages are single files. `admin.ts` (about 210 lines) is the user roster, the post form, and the category form, including nominee-image state. There are no domain events. A vote is a procedure on the backend. That is a reasonable size for the product. The boundary problem is that the procedure, the 2025 archive, and the widgets are not separated, so the next year of awards has to know about the exception.

---

## Medium

### M1. Cast, awards, and admin are hard to find. There is no search

**Area:** Regular user

The header is Inicio, Posts, Lore ([nav-mobile.png](../screenshots/nav-mobile.png)). Elenco is a button at the bottom of Lore (`lore.ts`). Nothing in the chrome points at `/personajes`, and the Lore link is not active while you are there. Admin is not linked at all until you are already an admin on the posts page (`posts.ts` line 13, "+ Nuevo post"). A new member who wants the cast, or an admin who does not remember `/admin`, has to already know.

There is no search control, route, or index. Lore is three stacked cards. The cast is eight bios. Posts will grow. Finding "Chelu" or a past award is scroll or memory. For this size of site that is friction, not a broken page. It becomes a real gap as soon as posts are the archive.

Home itself is a strong first screen ([home-desktop.png](../screenshots/home-desktop.png), [home-mobile.png](../screenshots/home-mobile.png)): the three jobs (vote, 2025 results, lore) are real buttons, the winner grid deep-links into 2025, and the demo banner tells the truth.

### M2. Pink text on the primary controls fails WCAG AA

**Area:** Accessibility, design

Computed style on `.btn--pink`: background `rgb(236, 72, 153)`, text `rgb(255, 255, 255)`, 20 px, weight 400, contrast **3.53:1**. The pending banner uses the same fill and white text at 18 px (`app.ts` styles, `.pending-bar`). AA for this size and weight is 4.5:1.

What already passes or is close: body `#1F2937` on cream, muted `#4B5563`, links in `--c-blue-ink`, yellow fills with black text, a 4 px focus ring, a skip link, `aria-expanded` on the menu, fieldset legends that are visually hidden, bar charts that expose the number in text, and a global `prefers-reduced-motion` cut.

The mobile menu does not trap focus. Escape closes it (`app.ts`, `closeMenu`). That is acceptable for a short dropdown and incomplete for a keyboard user who tabs into the hero while it is open.

### M3. The title underline runs through the subtitle

**Area:** Design

`styles.scss` draws `.page-title::after` near the bottom of the heading and pulls `.kicker` up with `margin-top: -1.6rem`. On Lore the pink rule crosses the tagline ([lore-mobile.png](../screenshots/lore-mobile.png)). On the 404 it crosses "otra dimensión" ([not-found-desktop.png](../screenshots/not-found-desktop.png)).

### M4. Fragment scrolling can park a heading under the sticky header

**Area:** QA, accessibility

`/posts/premios-2026#momento-destacado` did scroll (scrollY about 1175). The target's `getBoundingClientRect().top` was about 0, which is underneath the sticky header and the demo bar. Contest sections set `scroll-margin-top: 9rem` (`year-contest.ts`). 9 rem is 90 px. The header alone is taller than that once the demo bar, and especially the pending bar, is on screen.

`post-detail.ts` lines 56–62 also scroll from an effect that runs when the **post** resource resolves, not when categories have rendered. In demo mode both are fast and the deep link moved. On Firebase, `listCategories` can still be in flight when `setTimeout(0)` looks up the id and finds nothing. Anchor scrolling is enabled in `app.config.ts`, and it has the same race if the target is not in the first paint.

### M5. `/admin` has no route guard, and a non-admin is sent to the Firebase console

**Area:** QA, authorization

`app.routes.ts` line 19 is a lazy component with a title and no `canActivate`. The template hides the forms when `!user.isAdmin`. That matched the walk: signed out shows login ([admin-logged-out-desktop.png](../screenshots/admin-logged-out-desktop.png)); Kevin sees a refusal ([admin-non-admin-desktop.png](../screenshots/admin-non-admin-desktop.png)).

The refusal says to add the account in the Firestore `admins` collection from the Firebase console. In demo mode that is the wrong instruction. Demo admin is the other button on the same page. Writes are still denied in `LocalBackend.requireAdmin()` and, in production, by the rules. The gap is the public route and the copy, not an open write.

### M6. Security rules are not part of deploy

**Area:** QA, release

`.github/workflows/deploy.yml` runs tests, injects Firebase web config, builds, and uploads Pages. It does not deploy `firestore.rules` or `firestore.indexes.json`. The README says to publish them by hand. A rules change in git can pass CI (`npm run test:rules` on the emulator) and still not be what production enforces. That is the drift that makes C1 and H4 permanent until someone remembers the manual step.

### M7. Posts and categories cannot be edited or deleted in the UI

**Area:** QA

Rules allow an admin to update and delete posts and to delete categories. The UI can create a post, replace a contest post by submitting the same year again (`createPost` when `contestYear` is set), and toggle `open`. There is no edit, no delete, and no way to fix a nominee list except by saving the same title so `slug(title)` collides. Confirmed by publishing "Bitácora de la Grieta" and landing on a read-only article ([post-created-desktop.png](../screenshots/post-created-desktop.png)).

A contest year number outside 2000–2100 throws. The body has no `maxlength`, while the rules cap it at 20 000 characters. The title input does match the 140-character rule.

### M8. Production tallies and the demo disagree, and the client mutates stored rows

**Area:** QA, state

Covered partly under H4: Firebase omits zero-vote names. Also, `LocalBackend.setCategoryOpen` assigns `cat.open = open` on the object already in the array (`local-backend.ts` around lines 108–113). `setUserStatus` mutates the stored account. Two demo tabs share `localStorage` and the last `save()` wins, so a vote in one tab can be dropped by a save in the other. Firebase uses a transaction for the vote. The demo does not.

`FirebaseBackend.castVote` writes `createdAt: serverTimestamp()` (line 83). The demo and the rules tests write a number. The rules do not require a type, so both pass. Anything that formats `createdAt` later will see a Timestamp in production and a number in demo.

### M9. Dependency advisories sit in the Firebase tree

**Area:** QA, dependencies

`npm audit` on the whole tree: 23 advisories (2 critical, 7 high, 14 moderate), many of them in `firebase-tools` and the emulator, which are dev dependencies.

`npm audit --omit=dev`: 1 critical, 4 high. The critical is `websocket-driver` (malformed WebSocket handshake, DoS). The highs are `@grpc/grpc-js` pulled in by `firebase` / `@firebase/firestore`. These are SDK transitives. `npm audit fix --force` is the wrong move. The path is to track Firebase releases and re-audit. They are not an application ballot bug.

Angular 22, Firebase 12, Vitest 5, and TypeScript 6 are current lines. The production build is inside its budgets.

### M10. Automated tests never render a component

**Area:** QA

| File | Tests |
|---|---|
| `local-backend.spec.ts` | 6 |
| `upload-policy.spec.ts` | 4 |
| `image-optimize.data.spec.ts` | 3 |
| `awards-2025.data.spec.ts` | 2 |
| `firestore.rules.spec.ts` | 10 (separate command, not in `ng test`) |

Nothing covers routes, the rejected-account copy, the `#` links, `DatePipe` output, admin forms, or the tally display. The rules suite is the strongest test in the repo and it is also the one this environment could not execute.

---

## Low

### L1. Lore headings share one id as soon as a second place exists

**Area:** Accessibility

`lore.ts` line 31 sets `id="loc"` inside `@for (l of locations)`. There is one location today, so the DOM has a single `loc` (checked). The second place would duplicate the id and the `aria-labelledby="loc"` target.

### L2. The same person is spelled two ways

**Area:** Domain data

`lore.data.ts` line 43 uses `Migeru-san`. `awards-2025.data.ts` and the 2026 demo nominees use `Migueru-san`. The cast page and the awards page disagree.

### L3. The demo's "cuenta pendiente" button is a specific user, not a status

**Area:** QA

`signInPending` always loads `user-kevin` (`local-backend.ts`). After Kevin is approved, the button still says "Entrar como cuenta pendiente" and signs in an approved voter. Useful once you know. Misleading the second time. There is no rejected persona and no second approved member. Yohane and Ralex can be moderated and cannot be signed in as.

### L4. An admin who changes their own user row is forced back to `approved` in memory

**Area:** QA

`firebase-backend.ts` lines 141–143, inside `setUserStatus`: if `me.uid === uid`, the signal is set to `status: 'approved'` no matter which status was written. Session construction already treats `isAdmin` as approved (`ensureAccount` path, lines 33–39). The assignment is still wrong if that shortcut is ever removed.

### L5. Emoji are the icon system

**Area:** Design taste

Home, awards, and lore headings use emoji as markers (tornado, trophy, gamepad, speech balloon). The menu uses `☰` and `✕`, with a text alternative, which is fine. The decorative emoji are the generic part of an otherwise specific comic UI. See design.md for the stamp direction. This is taste, not a functional defect.

### L6. Social metadata is homepage-only, and lore HTML is trusted

**Area:** SEO, hardening

`src/index.html` has a solid default: description, `og:*`, Twitter card, `theme-color`, `lang="es-CO"`, canonical, favicon svg and ico, `og-image.png` (real PNG, 63 kB, served as `image/png`). None of that updates per route. Post titles stay "Post — VengaJustiLolis", including a missing post ([post-missing-desktop.png](../screenshots/post-missing-desktop.png)), which is an in-app error and still HTTP 200, as every GitHub Pages path is.

`home.ts` and `lore.ts` bind static strings with `[innerHTML]` so `<strong>` and `<em>` render. The strings live in the repo, not in Firestore. Post bodies correctly use text interpolation and `white-space: pre-line`. The innerHTML path is safe only while lore stays a compile-time constant.

There is no Content-Security-Policy.

---

## Regular-user summary

The first screen is confident and on-brief. Voting, last year's results, and the lore are obvious. Posts are readable, the empty year and the missing post explain themselves, and the closed category shows a winner without asking you to sign in. The confusing parts are: the cast is hidden, nothing is searchable, a rejected member is told they are pending, the 2025 section links do not point at the page you are on, and several official dates are a day early. The ballot itself, once you are approved, is a clear radio plus a confirm button, and it does not let you vote twice in the same category.

## QA and engineering summary

Authorization on **writes** is thoughtful and tested: one vote, approved accounts only, admins for content, users cannot self-approve. Authorization on **reads of the tally** undoes the secrecy the UI pretends to have (C1). Rules can drift from production because deploy does not publish them (M6). Routing mostly works, including `/votar`, with the `<base href>` hole on in-page links (H2) and a sticky-header hole on fragments (M4). There is no component test (M10). The production build is healthy and small.

## Architecture summary

The backend port is the right seam, and keeping lore as data rather than a CMS is a deliberate domain choice. Around that, the model is anemic, `shared/` holds the voting feature, 2025 bypasses the aggregate, and strict typing is only partial (H5, H6). SOLID pressure is mostly SRP (the admin page, the `Backend` interface) and DIP (`slug` imported from the demo backend). It is not over-abstracted. `BackendHolder` is a small workaround, not a framework.

## Design-taste summary

This is not a generic generated interface. The halftone, hard shadow, Bangers wordmark, and yellow/cyan/magenta ink belong to this group, and they hold together on desktop and on a phone. The misses are craft inside that system: white on `#EC4899` at button size (M2), the title rule cutting the subtitle (M3), emoji standing in for stamps (L5), and initial-only portraits where the 2025 heroes already show the CSS pattern language the cast could use. Art direction is in [design.md](design.md). No external design-critique skill was available to invoke.
