# Improvement plan

Phased work for **VengaJustiLolis Alv Z**. Each item points at a finding in [audit.md](audit.md), except Phase 5, which adds a Google profile and an agent connector. Phase 1 and Phase 2 are implemented in the app. Do not add more award years in the admin until the rules deploy secret is set, if production should enforce the new tally reads. Phase 3 stays inside the comic system described in [design.md](design.md). No "impeccable" or other design-skill package is installed here; Phase 3 is the art direction from that document.

## Phase 1 — Quick wins

Status: implemented.

Small, user-visible fixes. No module move.

1. **Say "rechazada" when the account is rejected (H1).** In `app.ts`, branch the banner on `status`. In `pending-account.ts`, change the heading and the first paragraph when `status() === 'rejected'`. Drop the pending explanation in that branch. Check both strings against [contest-rejected-desktop.png](../screenshots/contest-rejected-desktop.png).
2. **Stop showing a running tally while a category is open (C1, UI half).** In `year-contest.ts`, after a vote, show "Ya votaste por X" and do not render `app-bar-chart` until `!c.open`. Keep the chart for closed categories. The rules change that actually hides the data is Phase 2; this stops the page from teaching people the count.
3. **Fix award jump links (H2).** Replace `[href]="'#' + c.id"` with a click handler that does not navigate, or with `routerLink` to the current post plus `fragment`. Do not use a bare hash while `<base href>` is set. Add a unit or component test that the resolved URL stays on `/posts/premios-2025`.
4. **Format calendar dates in the zone you mean (H3).** Store contest and fallback timestamps at noon UTC, or format with an explicit `UTC` timezone in the pipe, so 1 Nov does not become 31 Oct in `es-CO`. Cover `fallbackContestPost` and the demo seed with a test that formats in `America/Bogota`.
5. **Pull the kicker out from under the title rule (M3).** Remove the negative margin, or move `.page-title::after` so it sits in the heading's own padding. Re-check Lore and the 404 at 390 px and 1440 px.
6. **Put Elenco in the header (M1).** Add `/personajes` to `links` in `app.ts`. Four items still fit the mobile dropdown.
7. **Set the document title from the post (L6).** When `post.value()` resolves, set the title to the post title plus the site name. Use "Te perdiste en la Grieta" when the post is missing.
8. **Raise button contrast (M2).** Set `.btn--pink` text to `#000` (the black keyline can go). Set `.pending-bar` text to `#000` as well, or change the fill to `--c-pink-ink` if the text stays white. Re-measure; target at least 4.5:1 at 20 px.

## Phase 2 — Core fixes, modular structure, and security

Status: implemented.

### Voting integrity and rules

1. **Close the tally read (C1).** In `firestore.rules`, allow `tallies` read only when the matching category has `open == false`, or only to the signed-in user who already has a vote document. Prefer closed-category reads so results stay public after the vote and secret before it. Extend `firestore.rules.spec.ts` with an anonymous read that fails while `open == true` and succeeds after close.
2. **Validate category writes (H4).** Require `nominees` to be a list of strings, size-capped (for example 30 items, 80 characters, no `.` `/` `*` `[` `]` `~`). Require `open` to be bool and `order` to be int. Reject `image` unless it is absent or an https URL on the Supabase public prefix. Mirror the same checks in `LocalBackend.saveCategory` and disable the save button in the form when a name is illegal, with a sentence that explains why.
3. **Include every nominee in the Firebase tally response (H4, M8).** When reading counts, start from `category.nominees` at zero the way `LocalBackend.tally` does, so production charts match the demo.
4. **Publish rules from CI (M6).** Add a guarded workflow, or a job in `deploy.yml`, that runs `firebase deploy --only firestore:rules,firestore:indexes` only on `main`, with a service account stored as a secret. Until that exists, the README's manual step is the production boundary and it will drift.
5. **Guard `/admin` (M5).** A `canActivate` that waits until `backend.user` is known, redirects anonymous users to a sign-in state, and sends non-admins back to `/posts`. Change the demo refusal so it does not mention the Firebase console.

### Domain boundaries

Target layout. `shared/` keeps only pieces that mention no award, no user, and no post.

```
src/app/
  identity/          session facade, pending-account, admin roster, route guards
  awards/            category, vote, tally, year-contest, bar-chart, awards-2025 archive
  editorial/         post list, post detail, post form
  lore/              lore page, characters page, lore.data.ts
  media/             image-field, optimize, upload client
  shared/            nothing domain-specific; global look stays in styles.scss
```

Moves that matter more than the folder names:

1. **Move `slug`, `voteId`, `canParticipate`, and `contestYearFromId` into `awards/` (or a tiny `domain/` file both backends import).** Delete the import from `firebase-backend.ts` into `local-backend.ts` (H6).
2. **Split `Backend`.** Identity port, awards port, editorial port. The UI injects the one it uses. Keep a single Firestore implementation behind them so the rules stay the source of truth. Do not invent a repository framework.
3. **Treat 2025 as an archive inside awards, not a page exception.** Either import `AWARDS_2025` from the awards module only, or load it as closed categories so `YearContest` can render it and `post-detail.ts` loses the `=== 2025` branch. Home should read the same source as the post.
4. **One winner slab.** The yellow block is copied in `awards-2025.ts` and `year-contest.ts`. One component.
5. **Stop mutating demo rows (M8).** Copy the category or account before changing `open` or `status`. A second tab can stay last-write-wins; document that demo is one browser.
6. **Turn strict mode on (H5).** `strict`, `strictNullChecks`, and `strictTemplates`. Replace `as` casts at the Firestore boundary with parsers like the existing `asAccount()`. Type catch clauses as `unknown`. Fix what the compiler reports; do not suppress it with a new `any`.
7. **Give the admin page one child per job.** Roster, post form, and category form as components under `identity/`, `editorial/`, and `awards/`. The route component only chooses which to show.
8. **Tests at the seams this phase touches.** Rules tests for the new tally read and the nominee charset. A component test for rejected vs pending copy, the 2025 fragment URL, and "no chart while open". Keep using Vitest.

Do not add a generic state library. Signals and `resource()` are enough.

### Forms that match the rules

- `maxlength` 20 000 on the post body, matching `firestore.rules`.
- Reject duplicate nominee lines.
- Warn, in the confirm button's accessible name, that a vote cannot be changed. The rules already set `allow update, delete: if false` on `votes`.

## Phase 3 — Design refresh

Status: implemented.

Apply [design.md](design.md). Stay in the fanzine. Do not introduce a new palette, a gradient mesh, a card grid of features, or a component library theme.

1. **Black text on pink fills (M2),** if Phase 1 did not already land it. Re-screenshot the home hero, the active nav item, and the pending banner at 390 and 1440.
2. **Replace heading emoji with one inked stamp (L5).** A single inline SVG burst used for "ganadores", "voz del pueblo", and the gameplay note. Keep the group's sentences.
3. **Repair the title / kicker collision (M3)** if Phase 1 slipped. The pink rule belongs to the heading, not the sentence under it.
4. **Cast portraits in the existing pattern language.** `awards-2025.ts` `bg()` already builds comic fills when there is no photo. Use a per-character variant of that for the circle, until real busts exist. Do not use stock avatars or a new illustration style.
5. **Masthead: Inicio, Posts, Lore, Elenco (M1).** Same buttons, same border, same Bangers. Active state stays the pink fill with black text after the contrast fix.
6. **One chart palette.** Delete the copied `COLORS` / `AVATAR` arrays and read the CSS variables.
7. **Scroll padding.** Set `scroll-padding-top` on `html` to the sticky header plus the demo bar, and keep `scroll-margin` in sync (M4), so a category deep link clears the yellow bar.
8. **Verify in the browser** at 390 and 1440: home, posts, 2026 ballot (logged out, pending, rejected, voted), 2025 results, lore, cast, admin, 404. The contrast check is a measurement, not a glance.

## Phase 4 — Nice-to-haves

Status: implemented.

Search stays out: the public archive is three posts. Demo image upload stays off. The mobile menu still has four links, so it has no focus trap. `npm audit --omit=dev` still reports the Firebase transitive advisories (`websocket-driver`, `@grpc/grpc-js`); the SDK was not force-downgraded.

- **Edit and delete** for posts and categories, wired to the rules that already allow them (M7). Confirm before delete.
- **Search** across post titles and the cast, as a lore index styled like the comic search of a printed contents page, not a SaaS command palette (M1). Skip it if the archive stays under a dozen posts.
- **Per-route description and canonical URL** for posts and lore (L6). The default Open Graph image can stay.
- **Demo personas** labeled by name and status: pending, rejected, approved member, admin (L3). Stop overloading "cuenta pendiente".
- **Content-Security-Policy** that allows the Google font host and the Supabase function origin, and nothing else (L6).
- **Unique lore heading ids** before a second location is added (L1). Fix the Migeru / Migueru spelling in one direction and use it in both files (L2).
- **Component and route tests** for the admin form validation and the fragment scroll (M10).
- **Firebase upgrade** when a release clears `websocket-driver` and the `@grpc/grpc-js` advisories (M9). Re-run `npm audit --omit=dev`. Do not force-downgrade the SDK.
- **Image upload in demo** only if you need screenshots of it. A local object URL is enough. Do not weaken the Edge Function to make the demo upload for real.
- **Focus trap** on the mobile menu if the dropdown grows past four links (M2).

## Phase 5 — Google profile and an agent connector

Status: implemented.

The account screen is `/cuenta`. A new Google account stores an empty nickname until the person saves one, and voting stays blocked until then. The MCP process is `npm run mcp`. It reads the demo catalog when Firebase env vars are empty and does not write.

Two additions. Neither is a quick win. Build them after Phase 2's identity split if that split lands first; otherwise keep the new UI under `src/app/pages/` and the new fields on `UserAccount` in `src/app/core/backend/models.ts`, and move them when the folders move.

### Simple Google registration, with a full account screen

Google sign-in already exists (`FirebaseBackend.signIn` uses `signInWithPopup`). What is missing is a profile the person can see and finish. Registration stays "sign in with Google, then confirm who you are." There is no password form.

The account document gains two fields next to the ones it already has (`email`, `displayName`, `photoURL`, `status`, `createdAt`, `approvedAt`, `approvedBy`):

| Field | Required | Source | Rules |
|---|---|---|---|
| `email` | yes, from Google | ID token. The person cannot type a different address | Read-only in the UI. Keep the existing `emailOk()` check |
| `nickname` | yes to finish registration | Typed by the person. Shown everywhere the group sees a name (ballots stay anonymous; posts and the account screen use this) | String, 1–40 characters, trimmed. Not the Google `displayName` |
| `birthday` | no | Date input. Stored as `YYYY-MM-DD` or `null` | Optional. No age gate. Absent means "sin fecha" |

`displayName` stays the Google name for the admin roster. The public name is `nickname`.

Build the whole account surface in the app, in the same comic system (yellow header, black border, pink only as a fill with black text):

1. **Route `/cuenta`.** Title `Tu cuenta — VengaJustiLolis`. Linked from the header once there is a session (the wordmark row gains the nickname, not a fifth always-on item that crowds Inicio / Posts / Lore / Elenco).
2. **Signed out.** The page explains that the group uses Google, then one button: "Iniciar sesión con Google". In demo mode the same page offers the existing admin and pending demo buttons, labeled as demo.
3. **Finish registration.** After the first Google sign-in, if `nickname` is empty, send the person to `/cuenta` and block voting until they save a nickname. Approval stays a separate step: a new account is still `pending` until an admin accepts it. Birthday can be left blank.
4. **Profile, signed in.** One card shows the photo, nickname, email, birthday or "Sin fecha", and the status (pendiente, aprobada, rechazada). A form on the same page edits nickname and birthday only. Email is text, not an input. Save and a success notice. Sign out on the same card.
5. **Admin roster.** Each row shows nickname, email, and status. Approving still does not edit the profile.
6. **Persistence.** `LocalBackend` stores the new fields in the demo database. `FirebaseBackend.ensureAccount` creates `nickname` from a trimmed Google name only as a placeholder, then the person confirms it. The user may update **only** `nickname` and `birthday` on their own `users/{uid}` document. Admins still change only `status`, `approvedAt`, and `approvedBy`. Extend `profileKeys()` and add an `update` rule for the owner that cannot touch `status`. Cover both writes in `firestore.rules.spec.ts`.
7. **Demo.** `signIn` and `signInPending` seed a nickname. Kevin's birthday stays empty so the optional state is visible.

Do not collect a birthday to decide who may vote. Do not show the birthday on public posts.

### API / MCP connector for AI agents

The site is a static client. Agents need a server they can call. Add a small MCP server in `mcp/` (Node, `@modelcontextprotocol/sdk`, stdio transport) that reads the same public data the site shows. It does not cast votes and it does not write Firestore.

Tools, all read-only in the first cut:

| Tool | Returns |
|---|---|
| `list_posts` | id, title, date, tags, whether it is a contest |
| `get_post` | title, body, author nickname, contest year |
| `list_characters` | id, name, bio from `lore.data.ts` |
| `get_lore_summary` | synopsis and location text |
| `list_award_categories` | year, title, open or closed, nominees. Counts only when the category is closed |
| `get_account` | requires a Firebase ID token passed by the agent. Returns email, nickname, birthday, status for that uid. No token, no profile |

Run it with `npm run mcp`. Document the command and the tool list in the README. Secrets stay in the environment (`FIREBASE_PROJECT_ID` and a read path); the repo keeps them empty. A later cut can expose the same tools over streamable HTTP for a hosted agent. Do not put the service-role key or the Supabase secret in the MCP process.

## Suggested order of proof

After each phase, `npm test -- --watch=false` and `npm run build` should pass, and Phase 2 should also pass `npm run test:rules` on a machine with Java 21. Re-walk the rejected account, a 2025 in-page link, a deep link to a 2026 category, and one vote, at both widths, before calling the phase done.
