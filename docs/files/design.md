# Design

The visual system is a printed-comic / fanzine treatment of a WhatsApp group that became a shared RPG. It is inherited from the old awards site and implemented as CSS variables in `src/styles.scss`, with the rest of the styling inside each component. This note describes the system that is actually in the code.

The Spanish [guia-diseno.md](guia-diseno.md) matches the tokens below. Pink buttons and the pending bar use black text on `--c-pink` so the contrast stays at AA.

## Principles that the CSS actually enforces

1. **Panel.** Cards are white, 3 px black border, hard offset shadow (`--sh`, `--sh-sm`, `--sh-lg`). No blur.
2. **Controlled mess.** From 768 px, `.tilt-l` and `.tilt-r` rotate cards by 0.6°. Reduced motion removes the tilt.
3. **The result comes first.** A closed category paints the winner in a yellow slab before the bar chart.
4. **Halftone page.** `--c-page` (`#FEFCE8`) with a 1 px dot every 20 px. The hero uses a denser dot on `--c-blue`.

## Color

| Token | Hex | Where it shows up |
|---|---|---|
| `--c-yellow` | `#FFCC00` | Header, winner slab, confirm button, pull quote, badges |
| `--c-blue` | `#00BFFF` | Hero, card headers, focus ring |
| `--c-pink` | `#EC4899` | Primary button, active nav item, title underline, footer "FINISH!" tab, pending banner |
| `--c-green` | `#22C55E` | Lore location header, chart series, cast |
| `--c-purple` | `#CC65FE` | Chart series, cast |
| `--c-orange` | `#FF9F40` | Chart series, cast |
| `--c-pink-ink` | `#BE185D` | "Leer más" and the home intro title. This is the pink that is safe on cream |
| `--c-blue-ink` | `#0369A1` | Default links |
| `--c-page` | `#FEFCE8` | Page background |
| `--c-text` / `--c-muted` | `#1F2937` / `#4B5563` | Body and meta |
| `--c-dark` | `#111827` | Footer |
| `--c-ink` | `#000` | Borders and button text |

White on `#EC4899` measures **3.53:1**. Buttons use that pair at 20 px and weight 400 (`styles.scss`, `.btn` / `.btn--pink`). The pending banner uses the same pair at 18 px (`.pending-bar` in `app.ts`). WCAG 2.2 AA for normal text is 4.5:1. Large-text AA (3:1) would need 24 px, or 18.67 px bold. These controls are neither. `--c-pink-ink` exists specifically so pink text on cream can pass, and the primary buttons do not use it.

Yellow is a fill, not a text color, except the demo bar (yellow on black) and the footer credit link. That part of the guide holds.

Chart and cast colors repeat the same six inks in `bar-chart.ts` (`COLORS`) and `awards-2025.ts` (`AVATAR`), copied rather than read from the tokens.

## Type

`html { font-size: 62.5% }` so 1 rem is 10 px.

| Role | Family | Use |
|---|---|---|
| Display | Bangers, then Impact | Logo, headings, buttons. Weight 400. Letter-spacing is wide |
| Body | Outfit 400/700 | 17 px body, line-height 1.6 |
| Retro | VT323 | Meta, badges, notices, vote counts, speech bubbles |

Self-hosted from `public/fonts` and `src/fonts` with `font-display: swap`. `src/index.html` preloads Bangers and Outfit. `font-src` is `'self'`.

Bangers is an all-caps display face. It works on the hero (`clamp(4.6rem, 13vw, 11rem)`, white with a black keyline) and on page titles. It is less successful as the button face at 20 px, where the contrast failure and the irregular letterforms stack.

## Space, shape, motion

Spacing tokens `--s-1` through `--s-8`: 4, 8, 12, 16, 24, 32, 48, 64 px. Content column max 1200 px. Long copy max about 900 px (`.narrow`, `.art`).

Border `--bw: 3px`. Hover lifts the control by 2 px and grows the shadow. `:active` pushes it back. `:focus-visible` is a 4 px blue outline, offset 3 px. `prefers-reduced-motion: reduce` kills animation, transition, and tilt.

The footer stamps a pink "FINISH!" tab over the dark band, 8 rem below the page. It is on-brand and it is also a large empty gap.

## Components

| Piece | Where | Notes |
|---|---|---|
| Masthead | `app.ts` | Sticky yellow bar, skewed wordmark, Inicio, Posts, Lore, Foro, and Entrar (or the nickname and Admin). Below 1024 px the links collapse behind a 48 px black button with an SVG menu icon and visually hidden "Menú". Escape closes it |
| Demo / pending bars | `app.ts` | Black status strip in demo mode. Pink strip when the session is not approved, with distinct copy for rejected accounts |
| Skip link | `app.ts` | Present. The handler focuses `#contenido` instead of using a bare `#` href, because `<base href>` would send `#id` to the site root |
| Buttons | `styles.scss` | `.btn`, `.btn--pink`, `.btn--yellow`, `.btn--blue`, `.btn--dark`. Min height 44 px |
| Cards | `styles.scss` | `.card`, `.card__head`, `.card__body` |
| Winner slab | home, awards, year-contest | Yellow box, retro label, display name. Duplicated in three templates |
| Bar chart | `shared/bar-chart.ts` | HTML bars, name and count in text, color is extra. Empty state: "Aún no hay votos." |
| Ballot | `awards/year-contest.ts` | Radios or checkboxes from `choiceMode`, yellow confirm button, progress "N de M votadas", disabled until a choice is picked and the account may vote |
| Speech bubbles | `awards-2025.ts` | "La voz del pueblo". Avatar is a literal `?` |
| Cast card | `characters.ts` | Circle with the first letter, name, bio. Factions are left-bordered strips |
| Forms | `admin.ts`, `styles.scss` | Labeled fields, comic borders. File input disabled in demo, with an explanation |
| Lists | `shared/data-table.ts`, `card-grid.ts`, `pagination.ts`, `filter-bar.ts` | Posts and forum switch cards/table. Admin uses the table. Pagination keeps long lists off an infinite scroll |
| Medals | `shared/medal-rack.ts` | Rank and organized-group medals on `/cuenta`. New kinds register on `MedalService` |
| 404 | `shared/not-found.ts` | "404: te tragó la Grieta" and a yellow home button |
| Alertas | `alert-host.ts` | Toasts and modal confirms for info, success, warning, error, and danger |

## Page-by-page

Screenshots from the December 2026 demo walkthrough live in `docs/screenshots/`. Older captures of the legacy sites (`a-*`, `b-*`) and of an earlier pass (`new-*`) are in the same folder.

| Screen | Desktop | Mobile (390 px) |
|---|---|---|
| Home, logged out | [home-desktop.png](../screenshots/home-desktop.png) | [home-mobile.png](../screenshots/home-mobile.png) |
| Mobile menu | — | [nav-mobile.png](../screenshots/nav-mobile.png) |
| Posts | [posts-desktop.png](../screenshots/posts-desktop.png) | [posts-mobile.png](../screenshots/posts-mobile.png) |
| Account, logged out | [cuenta-desktop.png](../screenshots/cuenta-desktop.png) | [cuenta-mobile.png](../screenshots/cuenta-mobile.png) |
| 2026 ballot, logged out | [contest-2026-logged-out-desktop.png](../screenshots/contest-2026-logged-out-desktop.png) | — |
| 2026 ballot, pending | [contest-pending-viewport-desktop.png](../screenshots/contest-pending-viewport-desktop.png) | — |
| 2026 ballot, rejected | [contest-rejected-desktop.png](../screenshots/contest-rejected-desktop.png) | — |
| 2026 ballot, after a vote | [contest-voted-desktop.png](../screenshots/contest-voted-desktop.png) | [contest-voted-mobile.png](../screenshots/contest-voted-mobile.png) |
| 2025 results | [awards-2025-desktop.png](../screenshots/awards-2025-desktop.png) | — |
| Empty contest year | [contest-empty-desktop.png](../screenshots/contest-empty-desktop.png) | — |
| Missing post | [post-missing-desktop.png](../screenshots/post-missing-desktop.png) | — |
| New post | [post-created-desktop.png](../screenshots/post-created-desktop.png) | — |
| Lore | [lore-desktop.png](../screenshots/lore-desktop.png) | [lore-mobile.png](../screenshots/lore-mobile.png) |
| Cast | [characters-desktop.png](../screenshots/characters-desktop.png) | [characters-mobile.png](../screenshots/characters-mobile.png) |
| Admin, signed out | [admin-logged-out-desktop.png](../screenshots/admin-logged-out-desktop.png) | — |
| Admin, non-admin | [admin-non-admin-desktop.png](../screenshots/admin-non-admin-desktop.png) | — |
| Admin, signed in | [admin-signed-in-desktop.png](../screenshots/admin-signed-in-desktop.png) | [admin-signed-in-mobile.png](../screenshots/admin-signed-in-mobile.png) |
| Admin, users | [admin-usuarios-desktop.png](../screenshots/admin-usuarios-desktop.png) | — |
| Admin, votes | [admin-votaciones-desktop.png](../screenshots/admin-votaciones-desktop.png) | — |
| Admin, lore | [admin-lore-desktop.png](../screenshots/admin-lore-desktop.png) | — |
| Forum | [foro-desktop.png](../screenshots/foro-desktop.png) | [foro-mobile.png](../screenshots/foro-mobile.png) |
| 404 | [not-found-desktop.png](../screenshots/not-found-desktop.png) | — |

## Layout collisions already visible

- The page-title underline (`.page-title::after`, `bottom: 1.2rem`) and `.kicker` (`margin-top: -1.6rem`) occupy the same band. On Lore and on the 404 the pink rule cuts through the subtitle. See [lore-mobile.png](../screenshots/lore-mobile.png) and [not-found-desktop.png](../screenshots/not-found-desktop.png).
- The sticky header plus the demo bar is taller than `scroll-margin-top: 9rem` on contest sections once the pending bar is also showing. A fragment scroll measured `#momento-destacado` at the viewport top, under the bar.
- The mobile menu is a yellow dropdown, not a scrim. Page content continues under it ([nav-mobile.png](../screenshots/nav-mobile.png)). That is readable. It does not trap focus, and Elenco is absent.

## Art direction

Keep the fanzine. Do not restyle this into a generic product page: no purple gradient, no bento grid, no interchangeable SaaS icons. The halftone, the black keyline, Bangers at display sizes, and the yellow/cyan/magenta ink are already specific to this group.

What to change, still inside that register:

1. **Ink, not emoji.** Section titles currently lead with tornado, trophy, gamepad, and speech-bubble emoji (`home.ts`, `awards-2025.ts`). Replace them with one or two rubber-stamp marks (a star, a burst) drawn as inline SVG, the way the footer heart is already a character rather than a picture.
2. **Pink is a fill for black text.** Primary buttons and the pending banner should use black or `--c-ink` on `#EC4899`, or move to `--c-pink-ink` when the fill is cream. The white keyline on display type can stay. It does not fix 20 px button text.
3. **Separate the title from its subtitle.** Give `.kicker` its own space under the pink rule, or move the rule into the title's padding so it cannot cross the tagline.
4. **Portraits for the cast.** Initials on flat circles ([characters-desktop.png](../screenshots/characters-desktop.png)) read as a placeholder. The 2025 category heroes already generate comic patterns in CSS when `image` is null (`awards-2025.ts`, `bg()`). Reuse that pattern language per character, or commission eight small busts. Do not drop in stock avatars.
5. **Masthead matches the map of the site.** Inicio, Posts, Lore, Foro, Entrar. Elenco and groups stay inside Lore. The current year's awards stay the pink home button. The lore CTA on the blue hero is yellow.
6. **One winner component, one chart palette.** The yellow slab and the six inks are copied. A single component fed by the CSS variables keeps the next category from inventing a seventh blue.
7. **Voice stays the group's.** Lines such as the footer quote and the 404 are doing the job. Do not replace them with neutral product copy. Do fix the rejected-account screen, which currently says "pendiente" and "rechazada" in the same card ([contest-rejected-desktop.png](../screenshots/contest-rejected-desktop.png)).

The identity fits the domain. The work is to print it more carefully, not to replace it.
