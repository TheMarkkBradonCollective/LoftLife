# Creator Asset Library

The creator layer for LoftLife interiors: a versioned asset catalog, a real
variation/finish system, placement and editing tools, room themes, server-validated
persistence, live multiplayer room sync and staff-only asset administration.

This document describes what was built, how it is structured, what is verified
and what is not.

---

## 1. What this adds

Before this work the game already shipped **2,122 placeable catalog records**
(73 original suite pieces, 55 expanded-collection pieces, 429 authored expansion
records and 1,627 imported CC0 models minus curated replacements), each with a
preview rendered from its own model, plus a grid builder with search, categories,
recolour, rotate, duplicate, undo, surfaces and preset layouts.

What was missing — and is delivered here — is the creator layer on top:

| Area | Delivered |
| --- | --- |
| Asset metadata | One versioned shared registry (`shared/creator/library.mjs`) with 13 curated shelves, sub-shelves, dimensions, version, availability, interaction honesty, placement rules, variants, finishes |
| Variations | 33 asset families (sofa → loveseat → sectional, bed → single → king, TV stand → wall unit, etc.) that swap in place |
| Materials | 38 named finishes across six material roles (upholstery, wood, metal, stone, paint, glass) plus light colour temperature, applied as a real roughness/metalness treatment |
| Catalog UI | Full-screen-height-safe asset browser: shelf rail with counts, search, interaction/style filters, themed collections, lazy previews, details pane, variation strip, finish and colour swatches, scale control |
| Placement tools | Redo, multi-select, group/ungroup, align/distribute-on-primary, scale, confirm placement, grid/angle/surface snapping toggles, quarter-tile precision mode, free 15° rotation |
| Room themes | Six editable themed starter rooms (`CREATOR_THEMES`) alongside the existing presets |
| Persistence | New per-object fields (`finish`, `scale`, `yaw`, `groupId`) plus quarter-tile coordinates, validated server-side against the asset's supported options |
| Multiplayer | Owner-published live room layout over the realtime gateway, persisted by the gateway and pushed to everyone standing in the suite |
| Administration | Staff-only asset retirement/restoration, rename, re-categorise and thumbnail override APIs + an **Asset library** tab in the admin dashboard, all audited |
| Permissions | Every write is checked by the existing owner/collaborator/staff rules; realtime verifies the suite owner and current room |

---

## 2. Data model

### 2.1 Shared creator library (`shared/creator/library.mjs`)

Plain ESM with no imports, so the browser, the Node authority, the preview
pipeline and the tests all read the same file.

```js
CREATOR_LIBRARY_VERSION   // 1, bumped when creator metadata changes
CREATOR_CATEGORIES        // 13 shelves → id, label, blurb, subcategories, match rule
CREATOR_FINISHES          // 38 finishes → id, label, role, hex, sheen, roughness, metalness
CREATOR_FAMILIES          // 33 families → variants [{ catalogId, label }]
CREATOR_THEMES            // 6 editable starter rooms
ASSET_CATEGORY_HINTS      // explicit shelf for the original/expanded ids
MAX_ITEMS_PER_ROOM        // 320 (unchanged from the previous authority cap)
MAX_ITEMS_PER_STOREY      // 200
SCALE_MIN / SCALE_MAX     // 0.8 – 1.2
PRECISION_STEP            // 0.25 tiles
```

Resolution helpers:

- `creatorCategoryFor(item)` / `creatorSubcategoryFor(item, category)` — shelf
  placement. Object-type rules win over the catalog's broad category, so a rug
  imported as `plants_rugs` still lands in Living, and a bed stored as `seating`
  lands in Bedroom.
- `familyForCatalogId(id)` — the variation family for a piece, if any.
- `finishOptionsFor(item)` — only the materials that shelf supports. A rug
  offers upholstery; a lamp offers metal/paint/glass/light; a desk offers
  wood/metal/paint/upholstery. Nothing claims a material it does not have.
- `interactionFor(item)` — the interaction the game actually implements
  (seating, sleep, lighting, media, structural) or `decorative`. Future hooks
  (appearance, inventory, audio) are reported separately and labelled "not
  connected yet" in the UI. Decorative pieces never advertise a fake action.
- `creatorMetadataFor(item)` — the single object the details pane renders.
- `filterCreatorAssets(items, { query, category, filter, collection })` — the
  same filter the browser uses, exercised by the acceptance tests.
- `sanitizeCreatorCustomization(item, input)` — authority-side validation of
  finish/scale/yaw/groupId with stable error reasons.

### 2.2 Placed object

`PlacedItem` gains four optional, backwards-compatible fields:

```ts
finish?: string;   // a supported finish id
scale?: number;    // 0.8–1.2, visual only
yaw?: number;      // 0–359.9°, used when angle snapping is off
groupId?: string;  // six to eight objects edited as one
```

Coordinates (`gx`, `gz`) now accept quarter-tile floats for precision mode; the
authority rounds to 0.25 and stores two decimals.

### 2.3 Database

- Suites and worlds keep their existing structured columns (`items_json`,
  `surfaces_json`, `mood`) — no blob schema change; the new fields simply
  round-trip inside each item record.
- New `asset_overrides` table stores staff overrides only
  (`id`, `availability`, `name`, `category`, `thumbnail`, `updated_by`,
  `updated_at`). Retiring an asset never rewrites saved rooms.

---

## 3. Placement and editing

The builder stays grid-first and gains:

- **Undo / redo** with a redo stack, cleared by any new edit, plus `Ctrl/Cmd+Z`
  and `Ctrl/Cmd+Shift+Z`.
- **Multi-select** — shift/ctrl/meta click toggles, a click on a grouped piece
  selects the whole group, select-all is capped at 40 pieces on the storey.
- **Group / ungroup** — 2–8 selected pieces share a `groupId`; the primary
  selection's transform is authoritative for align.
- **Align** — edge align on X or Z to the primary piece, or centre the selection
  on the primary, clamped to the room.
- **Scale** — ±0.05 within 0.8–1.2, applied to the model only; footprint,
  collision and previews keep the catalog size.
- **Snapping** — independent Grid / Angle / Surface toggles. Grid off places on
  quarter tiles; Angle off allows free 15° rotation via `yaw`; Surface controls
  wall-facing auto-orientation.
- **Confirm placement** — commits the live ghost through the same path as a
  floor tap, so touch users get an explicit confirm without a new rule path.
- **Selection indicator** — a thin, low-opacity edge outline on every selected
  mesh; no bloom or large glow.

Preview and placed geometry use the same `buildFurnitureGroup`, so a finish is
applied (roughness/metalness on non-emissive surfaces) and a scale is applied
before the object reaches the scene.

---

## 4. Customization and variations

- Colour swatches remain the quick palette. Choosing a raw colour clears the
  finish so the tint stays honest.
- Finish swatches are grouped by material role and filtered per asset.
- Variation switching swaps `catalogId` in place, preserving `uid`, position,
  rotation, wall, storey, active state and media URL, but **only within the same
  family**.
- Themes are applied exactly like presets: the floor contents and surfaces are
  replaced, nothing is locked, and every piece stays editable.

---

## 5. Persistence and authority

`server/validate.mjs` validates each item with the shared library:

- catalog id must exist (retired ids still resolve, so old rooms keep saving),
- finish must be supported by that asset → otherwise `400` with
  `detail.reason = "finish_not_supported"`,
- scale is clamped to 0.8–1.2, yaw to 0–359.9, group ids to a safe token,
- `gx`/`gz` accept quarters and clamp to 0–14,
- 320 items per property and 200 per storey.

Errors are surfaced with the existing API error shape, so the build HUD's sync
banner reports them like any other rejected save.

### Live multiplayer

`server/realtime.mjs` adds a `room` message:

1. Only a registered player may publish.
2. The suite number must equal the player's current room **and** the suite row's
   owner must be that player — both resolved server-side.
3. Writes are rate limited (20 per 5 s).
4. The payload goes through `sanitizeRoomState`, the same validator as HTTP saves.
5. The layout is persisted to the suite row, then broadcast with a revision to
   players standing in the same suite (`room` or `resident_room`).

On the client, the owner publishes a debounced (900 ms) snapshot while standing
in their own suite; a visitor in that suite applies the accepted layout to their
read-only view. Editing stays blocked outside your own space by the existing
`canEditRoom` rule, not by the UI.

---

## 6. Administration

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/creator/library` | public | version, categories, families, themes, coverage, overrides |
| `GET /api/admin/creator/assets?q=&status=&limit=` | staff | searchable catalog with effective availability |
| `PATCH /api/admin/creator/assets/:id` | staff | `availability`, `name`, `category`, `thumbnail`, `reset` |

Every mutation writes the append-only audit log. The admin dashboard's **Asset
library** tab lists assets, filters by availability, and retires or restores a
piece. New assets are added by shipping a catalog record and bumping its
`version`; nothing in the creator system needs rebuilding.

---

## 7. Performance and platforms

- The browser windows its grid (36 cards, +48 per "Show more") and every preview
  is `loading="lazy"`; only the models the player actually places are built.
- Category counts and metadata are computed from shared data, not fetched per
  card.
- The panel caps its height instead of covering the game, uses `dvh` units and
  safe-area padding, and switches to a Browse/Details segmented layout in mobile
  portrait. Every control is at least 34–36 px tall.
- Server-side caps keep a room renderable on a phone and reject oversized
  payloads before they reach the database.

---

## 8. Verification

A requirement-by-requirement audit, including the checks that were *not* run,
lives in [CREATOR-ASSET-LIBRARY-AUDIT.md](CREATOR-ASSET-LIBRARY-AUDIT.md).

Run with the repo's own commands:

```bash
npm run lint                                   # tsc --noEmit
node --test server/test/creator-library.test.mjs
node --test server/test/creator-asset-library.test.mjs
node --test server/test/creator-room-sync.test.mjs
npm test                                       # full suite
```

What is verified:

- **Shared library** (`creator-asset-library.test.mjs`, 10 tests): every family
  variant and theme item is a real catalog id; shelves are non-empty; finishes
  are scoped per shelf; unsupported finishes throw the stable reason; decorative
  pieces are never advertised as interactive; search/filter and precision
  snapping behave as the UI expects.
- **Server** (`creator-library.test.mjs`, 9 tests): library payload; a save
  round-trips finish/scale/groupId/quarter coordinates; unsupported finish is
  rejected; scale is clamped; retired assets still load; admin routes refuse
  players and anonymous callers; staff can retire/restore/rename/re-categorise.
- **Live multiplayer** (`creator-room-sync.test.mjs`, 4 tests, two real
  WebSocket clients): the owner's layout reaches a visitor in the same suite and
  is persisted; a visitor cannot publish; an unsupported finish is refused by the
  gateway; a player in a different suite receives nothing.
- **Client**: `tsc --noEmit` passes; the build panel renders all 13 shelves,
  2,122 assets, filters, asset cards with previews/variant/finish counts and the
  details pane (screenshot below).

### Screenshots

| Subject | File | Verified |
| --- | --- | --- |
| Creator catalog in the build sheet | `artifacts/creator/03-catalog-desktop.png` | Rendered and inspected |
| Asset details with the applied finish selected | `artifacts/creator/06-asset-details.png` | Rendered and inspected |
| Furnished suite (walk mode, saved) | `artifacts/creator/07-customized-room.png` | Rendered and inspected |
| Compact layout at 390 × 844 | `artifacts/creator/08-mobile-portrait.png` | Rendered and inspected |
| Compact details after picking an asset | `artifacts/creator/09-mobile-details.png` | Rendered and inspected |

The catalog capture was taken with the 3D canvas hidden (the WebGL scene was
starving the screenshot pipeline in this VM); the rest show the live scene. The
390 px layout is a real compact rendering, not a device-emulation mock, but no
physical Android device was used.

### Not verified

- Browser-level two-client multiplayer (the automated test uses two real
  WebSocket clients against the running gateway, not two rendered browsers).
- Touch interaction on a physical Android device; the responsive layout is
  CSS/`dvh`-based and type-checked only.
- Frame-rate impact of a heavily decorated room on low-end hardware.

---

## 9. Known limitations

- **Surface alignment** controls wall-facing orientation; automatic table-top
  mounting still relies on the existing host rule rather than a general
  host-picking system.
- **Free rotation** (`yaw`) is visual; the grid footprint and collision still use
  the four 90° rotations. A piece rotated 15° occupies its 90° footprint.
- **Multi-select drag** hides only the dragged mesh while dragging; the other
  selected pieces jump to their new positions on release.
- **Rotate** applies to the primary selection; rotate-all is not implemented.
- **Imported kits** remain part of the library under their own filter. The
  original LoftLife procedural pieces are the default "LoftLife Signature"
  filter; the catalog does not yet hide imported kits by default.
- **Live sync** covers registered suites. Guest rooms keep their existing
  in-memory guest-layout channel; worlds keep their server-authoritative build
  studio and revision snapshots.
- **Narrow windows** below 540 px use the compact creator layout even on a
  desktop browser. The header tab strip still scrolls horizontally rather than
  wrapping, so `Themes` can start off-screen on a 390 px screen.
- **Move, rotate, duplicate, delete and grouping** share the pre-existing builder
  handlers and are covered by the server suite, but were not re-clicked in the
  final browser pass (undo/redo, placement, finishes, variations, search, themes
  and the compact layout were).
- **Asset management UI** covers retirement, restoration and search. Adding a
  brand-new model still requires shipping a catalog record (the admin API stores
  metadata overrides, not new geometry).
