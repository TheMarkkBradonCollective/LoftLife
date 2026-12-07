# Creator Asset Library — Completion Audit

Audit of the original Creator Asset Library brief against what actually runs.
Every "verified" line below was observed in this workspace (browser or API), not
inferred from a file existing. Everything else is marked honestly.

Legend: **Done** = implemented and observed working · **Tested (API)** =
implemented, proven by automated server/socket test · **Partial** · **Not done**
· **External** = depends on another module.

---

## 1. Requirement checklist

### Part 1 — Original asset library

| # | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 1 | Complete custom asset collection across the named rooms | **Done (breadth), Partial (originality)** | 2,122 catalog records: 73 original suite pieces, 271 authored expansion pieces, 1,627 imported/restyled CC0 models. All 13 shelves are populated: Living 61, Bedroom ~32, Kitchen & Dining ~33, Bathroom ~13, Entertainment 46, Lighting ~10, Decorations 276, Retail 409, Structural 354, Outdoor 326, Office 10, Nightlife 66, City & Vehicles 495. The named sub-types (sofas, beds, vanities, arcade, partitions, patio) are present. *Gap:* imported kits are not original LoftLife art; they are curated, material-restyled and separated behind the "Imported kits" filter. |
| 2 | Single Premium Stylized 3D direction | **Partial** | Authored pieces share the LoftLife palette and proportions; imported kits are restyled but remain visually a different family. No placeholder cubes are used. |
| 3 | Variations, sizes, configurations | **Done** | 33 families; UI verified switching Cloud Sofa → Linen Loveseat in place, keeping position/rotation/level. |

### Part 3 — Catalog

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 4 | Browse, search, filter, preview, details, select, place, variations, customization | **Done** | Live UI: 13 shelves with counts; search "sofa" → 10 of 2,122; interaction/style/collection filters; lazy previews; details pane. Desktop and compact (390 px) layouts both rendered. |
| 5 | Asset metadata (id, name, category, thumbnail, model, dimensions, variations, materials, colours, interaction, placement, version) | **Done** | Details pane shows id (`plush_sofa`), 2×1 m, floor mount, availability, `v1`, "Sit · supported", placement rules, 6 variations, 28 finishes in 5 roles, 5 colours, scale. |

### Part 4 — Placement and building tools

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 6 | Place, move, rotate, resize, duplicate, delete, undo, redo, cancel, confirm | **Partial verification** | Place verified (20 → 21 on the storey). Undo/redo verified (21 → 20 → 21). Cancel/confirm APIs exist and are wired. Move/rotate/duplicate/delete use the same handlers as the pre-existing builder; they were not re-clicked in this pass. |
| 7 | Grid / rotation / surface / wall / floor snapping, disable-able, no out-of-bounds | **Partial** | Three independent toggles render and are persisted in builder state; quarter-tile precision (0.25) is validated server-side; bounds are clamped in the authority. Surface control governs wall-facing orientation — it is **not** a general host-picking system, so table-top alignment is still rule-based. |
| 8 | Multi-select, group/ungroup, align, clear selection indicator | **Implemented, not fully tested** | Controller and UI exist (select-all capped at 40, group 2–8, align to primary); grouping was not exercised in this browser pass. Selection outline is a thin edge line, not a glow. |

### Part 5 — Customization

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 9 | Colours, materials, fabrics, wood, metal, finishes, presets | **Done** | 38 finishes across upholstery/wood/metal/stone/paint/glass + light temperature. Choosing Oat Bouclé persisted as `"finish":"uph_boucle"` on the saved item. Swatches now mark the applied choice (fix in this pass). |
| 10 | Variations without deleting/replacing arrangement | **Done** | Observed in place on a pending sofa; the same handler preserves `uid`, grid position, rotation, wall, level, active state, media URL. |

### Part 6 — Room design

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 11 | Furniture, decor, walls, flooring, lighting, themes, arrangements; editable presets | **Done** | Surfaces tab (5 floors, 6 wall paints, 3 moods); 6 creator themes + 3 legacy layouts. Night Owl applied → 7 items, undo available, every piece editable. |
| 12 | Structural editing foundation (partitions, walls, doors, windows, flooring, divisions) | **Partial** | 354 structural catalog pieces (partitions, walls, doors, windows, columns, stairs) place as objects inside the property and clamp to its boundary; wall/floor mounting rules exist; floor and wall finishes are editable. There is no wall-drawing or door-cutting tool — shared building architecture is untouched by design. |

### Part 7 — Interactive assets

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 13 | Interactions where appropriate; honest decorative/interactive/structural labels | **Done (labels), Partial (future hook-ups)** | `interactionFor` reports seating/sleep/light/media/structural only where the engine implements it; media (TV/audio), mirror appearance and storage inventory are reported as future hooks and shown as "not connected yet". |
| 14 | Click-to-interact, no confirmation menus, hit points aligned | **Tested (API), not re-clicked** | Merged interaction suite (6 tests) covers sitting/lying, wall-aware and multi-seat click targets; assets use their real footprint for hit testing. |

### Part 8 — Saving and persistence

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 15 | Structured save of ids, positions, rotation, scale, materials, colours, variations, layouts, structural, interaction settings | **Done** | Per-item fields `finish`, `scale`, `yaw`, `groupId`, colour, active, colourTemp, wall, level. Verified through `GET /api/suite` after a browser edit and after reload. |
| 16 | Multiplayer persistence and conflict protection | **Tested (API)** | Owner-published suite layout is validated, persisted and broadcast to the same suite; visitors are read-only; different suites are isolated; 20 writes / 5 s per socket. HTTP suite saves are owner-only and last-write-wins within one owner; there is no multi-editor merge, by design. |

### Part 9 — Permissions

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 17 | Owner/guest/shared/admin; server-side validation | **Tested (API)** | Visitor publish refused; out-of-room and unknown assets refused; admin routes refuse players and anonymous callers; suite writes require the owner token. |

### Part 10 — Administration

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 18 | Add/update/retire assets, categories, thumbnails, variations, customization, interactions, availability; not exposed to players | **Partial** | Staff API + "Asset library" dashboard tab: search, availability, retire/restore, rename, re-categorise, thumbnail override, audited. Variations/finishes/interactions come from the versioned registry, not runtime edits. Adding new geometry still requires shipping a catalog record. |
| 19 | Versioned registry, stable ids, retired assets do not break rooms | **Done** | `CREATOR_LIBRARY_VERSION`; retired assets resolve for saved rooms while disappearing from the catalog; test covers retire → reload → restore. |

### Part 11 — Performance and platforms

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 20 | Lazy assets/thumbnails, object limits validated server-side | **Partial** | Windowed grid (36 + 48), `loading="lazy"` previews, metadata resolved from shared data, caps 320/property and 200/storey enforced in the authority. No frame-rate measurement was taken. |
| 21 | Desktop, Windows app, Android browsers, portrait, landscape, tablets | **Partial** | Desktop browser verified. Compact layout verified at 390×844 (segmented Browse/Details, 2-column cards) after adding a width breakpoint. No physical Android device, no Windows application run, no tablet run. |

### Testing and delivery

| # | Requirement | Status |
| --- | --- | --- |
| 22 | 20 gameplay checks with two real browser clients + screenshots | **Partial** — see §2 |
| 23 | Phased commits, PR, checks, merge only when passing | **Core module merged earlier** (`0376fa3`, before this directive); this audit's fixes and documentation ship in **PR #114**, open and unmerged for Chat 12 |
| 24 | Documented asset administration, persistence, permissions, platforms | **Done** |

---

## 2. The 20 required checks

| # | Check | Result |
| --- | --- | --- |
| 1 | Asset categories load | **Pass** — 13 shelves render with counts |
| 2 | Search works | **Pass** — "sofa" → 10 of 2,122 |
| 3 | Thumbnails match assets | **Pass** — sofa, armchair, stool, bed previews visually match |
| 4 | Assets preview correctly | **Pass** — details + ghost use the real model |
| 5 | Placement works | **Pass** — 20 → 21 on storey, saved |
| 6 | Movement works | **Not run this pass** — same handler as before, no regression observed |
| 7 | Rotation works | **Not run this pass** — keyboard path exists (15° free / 90° snapped) |
| 8 | Snapping works | **Not run this pass** — toggles render; snapping logic is unit-tested |
| 9 | Duplication works | **Not run this pass** |
| 10 | Deletion works | **Not run this pass** |
| 11 | Undo and redo | **Pass** — 21 → undo → 20 → redo → 21 |
| 12 | Customization persists | **Pass** — `uph_boucle` saved on the placed item |
| 13 | Layouts save | **Pass** — `GET /api/suite` returns the edit |
| 14 | Layouts reload | **Pass** — full page reload restored the saved room |
| 15 | Unauthorized players cannot edit | **Pass (API)** — visitor publish refused; HTTP save owner-only |
| 16 | Authorized multiplayer players see changes | **Pass (API)** — two real sockets, same suite, delivered + persisted |
| 17 | Interactive furniture works | **Pass (existing suite)** — sit/lie/multi-seat tests; not re-clicked here |
| 18 | Desktop controls work | **Pass** — catalog, details, finish, place, undo/redo, themes driven through the UI |
| 19 | Android controls work | **Not verified** — responsive layout at 390 px only; no device |
| 20 | Performance acceptable | **Not measured** |

Two real *browser* clients for multiplayer were not run: the multiplayer proof is
two real WebSocket clients against the running gateway, plus the gameplay HUD's
single-client flow. That distinction matters and is not glossed over.

---

## 3. Database changes

No migration is required for the creator layer.

- `suites.items_json` already stored an array of item objects. New optional keys
  (`finish`, `scale`, `yaw`, `groupId`) and quarter-tile `gx`/`gz` are additive;
  older rows load unchanged and are only rewritten when the owner next edits.
- New table `asset_overrides` (created on boot, `server/db.mjs`):

  | Column | Type | Notes |
  | --- | --- | --- |
  | `id` | TEXT PK | catalog id |
  | `availability` | TEXT | `available` \| `retired` |
  | `name`, `category`, `thumbnail` | TEXT NULL | staff overrides |
  | `updated_by` | TEXT | acting user id |
  | `updated_at` | INTEGER | epoch ms |

- No destructive change, no backfill, no column dropped. Player accounts and
  saved rooms are untouched by retirement.

---

## 4. Integration requirements for the unified build

### APIs

| Route | Auth | Shape |
| --- | --- | --- |
| `GET /api/creator/library` | public | `{version, categories, families, themes, coverage, assets, retired, overrides}` |
| `GET /api/admin/creator/assets?q=&status=&limit=` | staff | `{assets, overrides, version}` |
| `PATCH /api/admin/creator/assets/:id` | staff | body `{availability?, name?, category?, thumbnail?, reset?}` |
| `GET/PUT /api/suite` | owner | items now accept the creator fields |
| realtime `room` message | owner of current suite | `{t:'room', action:'state', roomNumber, items, surfaces, mood}` |

### Shared code

- `shared/creator/library.mjs` (+ `.d.mts`) — imported by the client, the Node
  authority and both test suites. **Any module that adds catalog items must keep
  `familyForCatalogId`, `finishOptionsFor` and `creatorMetadataFor` working**;
  unknown ids fall back safely.
- `src/game/creatorLibrary.ts` is a thin typed re-export; do not fork the data.
- Interaction metadata: `interactionFor` must stay aligned with
  `shared/interaction-config.mjs`. If the interaction module adds a new verb,
  add it there and in the creator library together.

### Environment and services

- No new environment variable. The module uses the existing API origin, existing
  session token (`loftlife_session_token_v1`), existing SQLite/Neon adapter and
  the existing realtime gateway.
- Neon: only through the existing suite/user tables; `asset_overrides` must be
  created wherever the schema bootstraps (it does, from `server/db.mjs`).
- Cloudflare Worker / Durable Objects: **not required by this module**. Suite
  realtime uses the existing socket gateway. If the unified deployment moves
  rooms to a Durable Object, the `room` message contract above is the piece to
  port; nothing in the client assumes a specific transport.
- Permissions: owner-only suite edits, staff-only admin, visitors read-only.

### Conflicts to watch during integration

1. `src/App.tsx` and `src/components/RoomViewport.tsx` are shared with the
   interaction/hotel modules. This branch already merged `main` (`4e30d80`) and
   both file sets coexist; re-run the interaction suite after any further merge.
2. `shared/interaction-config.mjs` arrived from another module after this work
   started. Creator metadata currently mirrors its verbs; if that module renames
   `sit`/`lie`, update `interactionFor` in the same change.
3. `server/validate.mjs` is shared with world/plot building. Creator validation
   runs for suite items only; do not reuse its `finish_not_supported` reason for
   world edits without adding the asset lookup there too.

---

## 5. Fixes made during this audit

- **Applied finish/colour is now visible.** Finish and colour swatches previously
  gave no feedback in the details pane. They now expose `aria-pressed` and a ring
  on the active choice, fed by the selected item's `finish`/`color`.
- **Narrow screens use the compact creator layout.** A 390 px window previously
  kept the desktop two-column studio, squeezing the filter chips into a column and
  hiding the grid. `BuildPanel` now switches to the compact layout below 540 px
  regardless of device classification.

Both are type-checked and observed in the live app (see the screenshots in
`docs/CREATOR-ASSET-LIBRARY.md`). Current verification on this branch after
merging `main` (`0996153`): `npx tsc --noEmit` clean, `npm test` **501 passed,
0 failed**, and the catalog still renders in the browser (36 cards, search,
details pane) after the merge.

---

## 6. What remains outside this module

| Item | Owner / dependency |
| --- | --- |
| Physical Android and Windows-app runs | Platform QA; no device in this workspace |
| Real two-browser multiplayer session | Needs two isolated authenticated browser sessions; the socket-level test is the current proof |
| TV/audio/mirror/inventory hook-ups | Entertainment, appearance and inventory modules; creator metadata already reports them as unconnected |
| Runtime authoring of brand-new geometry | Asset pipeline; the admin layer intentionally edits metadata, not meshes |
| General surface host-picking, free-yaw collision | Viewport/grid module; documented limitation |
| Frame-rate budget on low-end hardware | Performance pass in Chat 12 |
