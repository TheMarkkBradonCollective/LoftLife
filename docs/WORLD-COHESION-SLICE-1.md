# World cohesion — slice 1 (interior camera & lighting)

This slice is the first increment toward the `plan.md` P1 world foundation work. It
does **not** change city block geometry or art direction yet; it fixes two player-facing
bugs called out in the cohesion brief.

## Fixed in this slice

### Hotel interior camera (lobby & hallway)

- Removed the partial azimuth clamps on the Grand Hotel lobby and floor hallways.
  Orbit now matches suites: full 360° with rotating wall cutaway.
- Lobby (32 m × 24 m) and hallway (24 m × 8.4 m) register perimeter walls into
  cutaway buckets so isometric orbit hides whichever wall blocks the view.
- `cutawayForCamera` accepts separate `halfX` / `halfZ` for non-square interiors.

### Independent interior lighting

- TheCity day/night/golden mood no longer bleeds into fixed interiors (lobby,
  hallway, airport, clothing store). Those spaces use a stable warm hospitality
  light rig.
- Suite and resident rooms still follow the player's chosen lighting mood.
- Outdoor `world` view still follows the shared city mood control.

## Validation

- `npm run lint` (tsc)
- `npm test` (includes `camera-modes` rectangular cutaway case)

## Slice 2 (same PR branch)

### City art direction & M Street

- Warmer facade PBR palettes (`textures.ts`) aligned with Character Creator neutrals.
- District-driven facade style selection (`cityArtDirection.ts`).
- M Street boulevard gateway signage at the M × 15th civic crossing.
- Slightly higher outdoor ACES exposure (1.14) and refined hemisphere fill.

### In-world venue lighting

- `venueInterior.ts` detects when the player is inside a city venue footprint.
- `sceneLighting.ts` applies the same fixed hospitality rig used in the hotel while
  `location === 'world'` and the avatar is indoors.

### Transit / hotel anchor reconciliation

- `npm run sync:landmarks` generates `shared/city-landmarks.mjs` from `cityLayout` + venues.
- `shared/taxi-destinations.mjs` and `shared/transit-hubs.mjs` are the single source for
  Node (`server/transit.mjs`) and Cloudflare (`src/cloudflare/transit.ts`).
- Grand Hotel taxi arrival now matches the live door at **655.93, 502.58** (not the old
  Worker 552/406 or Node 505 Z drift).

### Wardrobe catalog

- Nine new shop pieces: polo, denim jacket, flannel, fedora, visor, pendant, ring,
  crossbody — with procedural meshes on the lightweight avatar rig and Character Creator
  garment mapping.

## Follow-up (slice 2 — draft PR)

See [WORLD-COHESION-SLICE-2.md](./WORLD-COHESION-SLICE-2.md): per-venue lighting,
M Street lampposts, Kenney office/kitchen/bedroom batch, wardrobe additions.

## Later slices

- District storefront tint mesh splitting
- Deeper facade PBR variety
- Transit coordinate reconciliation if layout edits touch hotel/airport anchors