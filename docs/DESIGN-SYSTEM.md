# LoftLife design system v2

**Status:** Phase 2A/2B/2C/2D implemented and reviewed on 7 December 2026. One menu and the shared
modal dialog are in place. Phase 2 is **not** finished: 223 art-palette values, measured contrast
and physical-device evidence remain. Phase 3 is blocked until the Phase 2 exit criteria in
[RECOVERY-PLAN.md](RECOVERY-PLAN.md) pass.

This is the single visual specification. [RECOVERY-PLAN.md](RECOVERY-PLAN.md) owns phase order,
[ACCEPTANCE.md](ACCEPTANCE.md) owns what is verified. The old
[HUD-REDESIGN.md](HUD-REDESIGN.md) is historical.

The direction is unchanged: a warm, playful social resort with a bare world HUD and liquid glass
only where the player asks for a surface. Nothing here introduces a second visual language.

---

## 1. Mark

The current overlapping-circles mark is **still in the product and is not approved**. Its
ownership is unconfirmed, so G4 requires an original LoftLife symbol and owner review before it
replaces anything.

Two original candidates are ready for the owner:

- [Logo review sheet](brand/logo-review.html) — rendered comparison, light/dark, 112/56/32/24 px
- [Candidate A — floorplan Ls](brand/candidates/mark-a-floorplan.svg) — architectural, tile-free
- [Candidate B — loft window](brand/candidates/mark-b-window.svg) — tile-based, strongest app icon

Recommendation for review: **B**, because it survives 24 px and favicon use more clearly. A is the
stronger architectural idea at display size. Neither is wired into the app, icons, favicon, PWA
manifest or social image. The wordmark stays Quicksand, pink → lavender → blue.

**Rule:** do not replace the current mark, and do not call either candidate final, until the owner
chooses or requests revisions.

---

## 2. Colour

The palette lives on `:root` in `src/index.css`; the v2 semantic layer is appended there.

| Token | Value | Use |
| --- | --- | --- |
| `--pink` | `#f472b6` | Brand lead, live accents |
| `--lav` | `#a78bfa` | Secondary accent |
| `--blue` | `#38bdf8` | Third accent, links on night |
| `--ll-gradient` | pink → lavender → blue | Primary action, selected state |
| `--ll-ink` | `#111827` | Text on paper |
| `--ll-ink-muted` | `rgba(17,24,39,.68)` | Secondary copy on paper |
| `--ll-ink-faint` | `rgba(17,24,39,.62)` | Metadata only; still AA on paper |
| `--ll-ok` / `--ll-warn` / `--ll-danger` | emerald / amber / red | State only |
| `--ll-scrim` | `rgba(9,12,20,.7)` | The only modal scrim |
| `--ll-live` | mint | Connected presence only |

Green stays reserved for traffic signals and connection state. Red/ember means destructive or
invalid. Brand colour is never used as an error colour.

### Glass, and why it is nearly opaque

Dialogue must be readable over a bright 3D scene. The glass panel therefore uses the pink/blue
radial tint over a **95–97% opaque** night surface, a bright edge, an inner highlight and a blur.
The player reads glass through the edge and tint, not through body copy. This was checked on the
lift, door, keycard and doorbell panels at phone and desktop sizes.

`prefers-reduced-transparency: reduce` flattens the glass to `#14182b`.

### Colour discipline

`npm run check:ui` ratchets raw hex in `src/components`, `src/hud`, `src/brand` and
`src/platform`. New UI must use tokens or semantic classes. **223 legacy hex values remain**,
mostly avatar, map, material and scene drawing; they are recorded in `scripts/ui-baseline.json`
and classified by domain in [COLOR-MIGRATION.md](COLOR-MIGRATION.md). They must be reduced, never
grown, by the remaining Phase 2 passes. UI chrome uses `--ll-ok-on-night` on dark staff surfaces so
the success tone stays legible.

---

## 3. Type

Self-hosted, SIL Open Font License, loaded in `src/main.tsx`.

| Role | Family | Size / line | Use |
| --- | --- | --- | --- |
| Display | Fraunces | 40 / 1.05 | Landing, arrival |
| H1 | Fraunces | 28 / 1.15 | Screen titles |
| H2 | Plus Jakarta Sans | 20 / 1.3 | Section titles |
| Title | Plus Jakarta Sans | 16 / 1.35 | Control and card titles |
| Body | Plus Jakarta Sans | 16 / 1.5 | Default reading and every input |
| Body S | Plus Jakarta Sans | 14 / 1.45 | Dense lists, secondary copy |
| Caption | Plus Jakarta Sans | 12 / 1.4 | Metadata, the hard floor |
| Mono | JetBrains Mono | 12 / 1.4 | Suite numbers, figures |

- **Hard floor: 12 px.** 8, 9, 10 and 11 px text is gone from application source and CSS; the
  ratchet fails if it returns.
- 13, 15, 17, 18 and 19 px arbitrary sizes were migrated to the scale (718 declarations in this
  pass); none remain in `src`.
- Inputs are 16 px so a phone keyboard does not zoom the page.
- Use the `.ll-t-display`, `.ll-t-h1`, `.ll-t-h2`, `.ll-t-title`, `.ll-t-body`, `.ll-t-body-s`,
  `.ll-t-caption` and `.ll-t-mono` classes for new copy.

---

## 4. Space, shape, depth and layers

- Space: 4, 8, 12, 16, 24, 32, 48.
- Radius: 12 controls, 18 cards and popovers, 24 sheets, full pills.
- Elevation: `--ll-shadow-1` popover, `--ll-shadow-2` sheet, `--ll-shadow-3` dialog.
- Z layers are semantic and must not be written as numbers:

| Token | Value | Use |
| --- | --- | --- |
| `--ll-z-world` | 0 | 3D world |
| `--ll-z-hud` | 100 | HUD, chat float |
| `--ll-z-popover` | 200 | Anchored popovers |
| `--ll-z-sheet` | 300 | Menus and sheets |
| `--ll-z-dialog` | 400 | Modal dialogs |
| `--ll-z-toast` | 500 | Toasts |
| `--ll-z-system` | 600 | Travel transition, admin, first-login |

All 19 arbitrary `z-[…]` utilities in UI source were moved to these tokens; the ratchet now
requires zero.

---

## 5. The one Dialog

`src/hud/primitives.tsx` exports `Dialog`, `Button`/`HudButton`, `IconButton`/`HudIconButton`,
`Field`, `Toggle`, `Segmented`, `HudBadge`, `HudPill`, `MenuCard`, `SectionHeading` and `MenuRow`.
New UI imports these; do not write another scrim, close button, focus trap or overlay shell.

### Variants and sizes

| Variant | Surface | Use |
| --- | --- | --- |
| `glass` | near-opaque night glass, pink/blue tint | In-world controls |
| `paper` | white aurora sheet | Reading, settings, auth-adjacent flows |
| `plain` | solid panel | Dense tools |

Sizes: `sm` 420 px, `md` 560 px, `lg` 760 px on ≥640 px screens.

### Behaviour

- **Phone:** full-width bottom sheet, capped at `100dvh` minus the top safe area; body scrolls,
  footer stays fixed, bottom padding includes the home-indicator safe area. On short landscape it
  becomes a centred panel with an internally scrolling body.
- **Desktop/tablet:** centred panel with 20 px page padding.
- **Anchored mode:** `anchor={{x,y,width}}` renders a popover with no scrim, clamped to the viewport,
  and leaves the world interactive. Used for door actions.
- 44 px close control in the header; Escape closes; the scrim closes a modal.
- Focus moves into the panel, is trapped, and returns to the trigger on close.
- `aria-modal` for modals; Escape and focus handling for both modes.
- Body scroll is locked while a modal is open.
- One scrim token. No component supplies its own.
- Entrance is 260 ms `ll-rise-in` (mobile) / `ll-pop-in` (anchored); reduced motion removes it.

### Controls

- `Button`: `sm` and `md` are **44 px**, `lg` 52 px; variants `primary`, `secondary`, `ghost`,
  `quiet`, `danger`; `loading` and `block` states; `aria-pressed` where relevant.
- `IconButton`: 44 px target, required `label`.
- `Field`: visible label, hint or error, 16 px input.
- `Toggle`: 44 px row, `role="switch"`.
- `Segmented`: 44 px options, `aria-pressed`.
- Disabled controls state the reason in visible copy where the reason is known.

The earlier 36/40 px small targets were removed because they contradicted the 44 px rule.

---

## 6. Screens and states

- Menus and reading surfaces use paper; transient world controls use glass.
- Every screen needs loading, empty and error states; an error says what happened and what to do.
- Destructive actions use the danger variant and never the brand gradient.
- The landing page keeps its light aurora, illustrated crew and existing wordmark. Its sign-in
  control is now 44 px.
- Auth keeps `.ll-auth-scrim` + `.ll-paper`; it is the reference paper surface.
- HUD text stays bare over the world; no new cards behind place names or chat.

---

## 7. Cross-platform contract

| Target | Requirement |
| --- | --- |
| Desktop browser | Keyboard and mouse; dialogs centred; Escape closes |
| Windows shell | Same browser surface; no Windows-only control sizes |
| Android / iOS browser | Touch targets ≥44 px; safe areas; no hover-only action; 16 px inputs |
| Portrait phone | Bottom sheet; one-column content; controls wrap, never clip |
| Landscape phone | Centred panel, internal scroll, close always visible |
| Tablet | Paper/glass panel at `sm`/`md`; no stretched phone layout |
| Reduced motion | No entrance animation; no bounce |
| Reduced transparency | Solid glass surface |

No dialog may rely on a fixed pixel height, a hover state, or a close control outside the viewport.

---

## 8. Review surface and evidence

`?dev=ui-lab` mounts the **real** primitives and four migrated overlays with mock data. It is a
development route, never linked from product navigation. Phase 2C/2D also ran against the real
game: the merged menu, Controls, Character Studio, Inventory, Shop, Wallet, Building map,
Building directory, Worlds and City Studio were opened in the running suite/city, and the menu and
studio were measured at all six viewports.

The Phase 2A/2B interaction run exercised, at **1440×900, 1366×768, 1024×768, 390×844, 844×390 and
320×568**:

1. Lift panel opens, a floor is chosen, the travel completes and the panel closes.
2. Door popover opens anchored, the owner unlocks, and the action reaches the caller.
3. Keycard terminal opens, `K` unlocks, and the panel closes.
4. Doorbell appears, Accept closes it and records the visit.
5. The real landing page and the sign-in sheet render at desktop and phone sizes.
6. Console and page errors: none.

The Phase 2C/2D menu/studio pass added: menu and studio contained within every viewport, no
horizontal overflow, every visible button at least 44 px, focus inside the dialog, body scroll
lock restored to its pre-menu state, Escape closes the menu, and the studio close control works.

Screenshots: [docs/review/phase2](review/phase2). The capture environment is headless Chromium on a
software renderer with a minimal fontconfig setup; the app’s own self-hosted fonts were used.

**Not verified here:** physical Android/iOS devices, the Windows shell, Safari or Firefox, a
two-client session, contrast measurement with a colour meter, and the travel modals in a live
taxi/airport flow. Those remain open Phase 2/4 evidence.

---

## 9. Migration status

| Area | Status |
| --- | --- |
| Tokens, type scale, z layers, scrim | done |
| `Dialog` + control set | done |
| Lift, door actions, keycard, doorbell | migrated |
| Brand name in live UI/data | done; old name is zero in `src`, `shared`, `server` |
| Original mark | candidates ready; owner review pending; nothing wired |
| `check:ui` | in `npm run verify`; tiny/off-scale type 0, arbitrary z 0, old name 0, 223 hex ratcheted |
| Remaining modal overlays | migrated to `Dialog`; `TravelTransition` remains a system state |
| Collapse the legacy second menu into `GameMenu` | complete; `WorldMenu.tsx` deleted |
| Actual-game surface pass | menu, controls, character, commerce, maps, worlds, studio |
| Contrast audit of every sheet | not done; visual inspection only |
| Android/Windows/Safari device pass | not done |

Phase 2 cannot pass until the 223 art-palette values are extracted, contrast is measured, and the
device/two-client evidence exists. The one-menu, one-dialog and 44 px interaction criteria pass.
