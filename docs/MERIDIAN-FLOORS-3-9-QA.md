# Meridian Floors 3–9 — Visual and Runtime QA

Date: 9 December 2026  
Status: **not approved for merge**. Do not merge or deploy.  
Scope: L3, L4, L5, L6, L7, L8, L9 residential floors.

## Result

The follow-up pass corrected the whole-floor camera, amenity ceilings, signage,
Club and Sky Lounge furniture, the Level 7 housekeeping label and the hallway
arrival point. Seven complete overhead 3D images and entrance views for every
amenity were captured in the running game.

The suite inventory, ownership, doorbell, persistence, neighbour isolation and
shell/multiplayer checks pass. Seven door/circulation tests still fail because
they assert the retired four-gallery layout. Those failures are listed below as
blockers; they were not hidden or skipped.

## Checks run

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** (Vite 8.3.8, 1933 modules) |
| `npm test` | **fail — 7 assertions in 2 files** (all retired gallery geometry) |
| Meridian geometry, residential floors, hotel layout, hotel architecture, building map, shells, multifloor, Meridian multiplayer | **pass** |
| Suite inventory | **305 suites** |
| Desktop browser | pass at 1024 × 768 |
| Handheld layout | pass at 390 × 844 CSS viewport |
| Physical Android | **not tested** — no device in this environment |

### Full test failures

All seven failures come from tests that still describe the former four-gallery
plan (`atrium`, `west`, `east`, `rear` galleries around a 24 m spine):

- `door-interaction-regression.test.mjs` — every hallway suite door has a reachable corridor-side approach
- `door-interaction-regression.test.mjs` — the four residential galleries are joined by walkable corridor
- `door-interaction-regression.test.mjs` — a shut leaf still lets the player reach its approach
- `door-interaction-regression.test.mjs` — shared interaction points equal the coordinates the builders create
- `door-collision.test.mjs` — two independent players are stopped by a closed suite door
- `door-collision.test.mjs` — rotated south and end doors use their world rotation for collision
- `door-collision.test.mjs` — hallway door approaches route from the gallery core to every suite door

The first failure is representative: it expects suite 301 on the **north** wall
of a central gallery, while the approved 124 m loop plan places 301 on the
**south** wall of the outer ring. The live `setFloorState` mapping, the shell
resolver and the plan-derived door slots agree with each other; the tests do
not. Rewriting them for the loop plan is still open work.

## Inventory and numbering

| Floor | Suites | Numbers | Count |
| --- | --- | --- | --- |
| L3 | Garden Deluxe / Loft Studio | 301–347 | 47 |
| L4 | Atrium Grand / Corner Signature | 401–447 | 47 |
| L5 | Terrace Suite / Loft Studio | 501–547 | 47 |
| L6 | Terrace Suite / Garden Deluxe | 601–647 | 47 |
| L7 | Loft Studio / Atrium Grand | 701–747; **711 housekeeping** | 46 |
| L8 | Corner Signature / Sky Penthouse | 801–847 | 47 |
| L9 | Sky Penthouse | 901–924 | 24 |
| **Total** | | | **305** |

### Suite 711 decision

711 was **not** restored. An approved architectural decision already reserves
it as the Level 7 housekeeping store:

- `docs/MERIDIAN-REDESIGN.md` — “Housekeeping stores — L7 slot 9 position”
- `docs/MERIDIAN-FLOORS-3-9.md` — `L7 46`, `711 = housekeeping`
- `shared/hotel-layout.mjs` — `HOUSEKEEPING_FLOOR`, slot 10

Restoring 711 would make the Level 7 count 47 and the building total 306, which
breaks the approved 305-suite inventory. The HUD now says
`Suites 701 – 747 · 711 is housekeeping`, so the number range is no longer
silently wrong. Ownership, doorbell, entry, redesign persistence and neighbour
isolation remain keyed to the 46 real L7 suites and pass their tests.

## Corrections in this pass

1. **Whole-floor 3D camera.** The overhead capture now locks the camera at
   `(0, 75, 6)`, target `(0, 0, 0)`, FOV 95, far plane 1200 and fog
   `700 / 1900`. Other interior containers and exterior geometry above the
   floor were the black-frame cause; the capture branch hides every mesh that
   is not part of the hallway subtree, plus hallway ceilings. Follow-character
   and the per-frame isometric FOV reset no longer override the capture camera.
2. **Seven complete overhead images.** `floor-3-overview.png` through
   `floor-9-overview.png` show the full 124 × 124 m plate, loop, core and suite
   ring from above. Floor 8 shows the furnished Club Lounge; floor 9 shows the
   Sky Lounge and penthouse ring.
3. **Club Lounge and Sky Lounge furniture.** `furnishSignatureLounge` builds
   three seating islands with sofas, tables, club chairs and pendants, a bar
   with stools and bottles, a feature wall, planting, floor lamps and drink
   anchors. It runs for `club-lounge-*` and `sky-lounge-*` instead of the
   generic lounge finish.
4. **Amenity ceilings.** Every non-outdoor amenity and lounge now owns a lit
   plaster ceiling plane at 3.36 m (`residential-ceiling-<space>`), so the
   back-face plate slab no longer reads as a black lid. The Sky Terrace is
   deliberately left open at room level and receives planters, perimeter
   daybeds, a centre daybed, tables and lamps.
5. **Signage.** `shopfront` now caps a fascia near the doorway width and near
   the 512:96 texture ratio, keeping the text under the wall head instead of
   clipping the frame. `shopfront` is also built for the outdoor Sky Terrace,
   which previously had no name fascia at all.
6. **Hallway arrival.** Leaving a lift used to put the player at
   `(0, -46)`, directly in front of Suite 405/805 with that suite’s Press E
   prompt. Arrivals now step out of the core at `(0, -21)` for Bank A and
   `(0, 21)` for Bank B, and a same-hallway floor change repositions the avatar
   to that core face.
7. **Narrow-screen HUD.** The desktop interaction pill at 390 px sat on top of
   the minimap, floor strip and vitals. It now moves to 7.5 rem above the
   bottom edge below 640 px.
8. **Stale inventory test.** `hotel-airport-layout.test.mjs` now asserts the
   approved 11 levels and 305 suites, with the last allocation at 924.

## Elevator and presence results

- **Bank A, floor 3 → 4:** normal ride executed from the Bank A landing. Floor
  selection opened, the 3D car transition ran, the HUD changed to Floor 4 and
  the presence line changed from the gaming-hall label to `Residential Loop`.
- **Bank B, floor 4 → 2:** normal ride executed from the Bank B landing. The
  panel marked Floor 4 “You are here”, listed 4, 2, L, B1 for the guest, and
  arrived at the Gaming Hall with `Gaming Hall Arrival · 1/60 here`.
- **Guest stop list:** 4, 2, L, B1. The guest contract does not expose the
  residential floors; Bank A/B route data still serves 2–9 (Bank A also 0, 1,
  10) from `shared/meridian-residential.mjs`.
- **Presence after a QA teleport:** the line can still show the previous
  server-side room (“Gaming Hall Arrival”, “Reading Library”) while the dev
  bridge has moved the avatar. This is a development-injection artifact:
  `qa.setLocation` changes React state only, and the authority never receives
  that move. A normal lift ride does update the label. Presence has **not**
  been suppressed; the stale dev state remains visible and is recorded here as
  an open dev-tool defect.
- **Two players:** automated occupancy, neighbour isolation and doorbell tests
  pass. A manual two-browser lift ride was **not** completed.

## Desktop and mobile

- 1024 × 768 desktop: HUD, minimap, vitals and interaction pill clear each
  other. Screenshot: `desktop-1024x768.png`.
- 390 × 844 handheld CSS viewport: the isometric room frames correctly; the
  minimap stays bottom-left and vitals bottom-right. After the CSS fix the
  interaction pill sits above them. Screenshot: `mobile-390x844-play.png`.
- Physical Android: **outstanding**. No device is attached to this workspace,
  so touch input, GPU load and safe-area insets are unverified on hardware.

## Screenshots (real in-game 3D)

Whole floor, 3D overhead:

- [L3](screenshots/floor-3-overview.png)
- [L4](screenshots/floor-4-overview.png)
- [L5](screenshots/floor-5-overview.png)
- [L6](screenshots/floor-6-overview.png)
- [L7](screenshots/floor-7-overview.png)
- [L8](screenshots/floor-8-overview.png)
- [L9](screenshots/floor-9-overview.png)

Circulation loop and suite entrances:

- [L3](screenshots/floor-3-loop.png) · [L4](screenshots/floor-4-loop.png) ·
  [L5](screenshots/floor-5-loop.png) · [L6](screenshots/floor-6-loop.png) ·
  [L7](screenshots/floor-7-loop.png) · [L8](screenshots/floor-8-loop.png) ·
  [L9](screenshots/floor-9-loop.png)

Amenity entrances, after ceiling/sign fixes:

- [L3 Winter Garden](screenshots/floor-3-amenity.png)
- [L4 Reading Library](screenshots/floor-4-amenity.png)
- [L5 Residents Fitness](screenshots/floor-5-amenity.png)
- [L6 Sky Terrace](screenshots/floor-6-amenity.png)
- [L7 Residents Kitchen](screenshots/floor-7-amenity.png)
- [L8 Club Lounge](screenshots/floor-8-amenity.png)
- [L9 Sky Lounge](screenshots/floor-9-amenity.png)

Before the ceiling/sign fix, same camera positions:
[L3](screenshots/floor-3-amenity-before.png) ·
[L4](screenshots/floor-4-amenity-before.png) ·
[L5](screenshots/floor-5-amenity-before.png) ·
[L6](screenshots/floor-6-amenity-before.png) ·
[L7](screenshots/floor-7-amenity-before.png) ·
[L8](screenshots/floor-8-amenity-before.png) ·
[L9](screenshots/floor-9-amenity-before.png)

Finished lounges:

- [Club Lounge entrance](screenshots/floor-8-club-lounge.png)
- [Club Lounge interior](screenshots/floor-8-club-lounge-interior.png)
- [Sky Lounge entrance](screenshots/floor-9-amenity.png)
- [Sky Lounge interior](screenshots/floor-9-sky-lounge.png)

Elevator evidence:

- [Bank B panel, Floor 4](screenshots/elevator-bank-b-panel-floor-4.png)
- [Floor 3 → 4 transition](screenshots/elevator-transition-floor-3-to-4.png)
- [Floor 4 arrival](screenshots/elevator-arrival-floor-4.png)

Desktop and handheld:

- [1024 × 768](screenshots/desktop-1024x768.png)
- [390 × 844](screenshots/mobile-390x844-play.png)

## Floor-by-floor

| Floor | Overhead | Suites | Amenity read | Verdict |
| --- | --- | --- | --- | --- |
| L3 | yes | 301–347, 47 | Winter Garden lit; sign reads | pass |
| L4 | yes | 401–447, 47 | Reading Library lit; sign reads | pass |
| L5 | yes | 501–547, 47 | Fitness lit; sign reads; equipment is very dark | pass with finish note |
| L6 | yes | 601–647, 47 | Sky Terrace lit at room level; furniture sparse from the door | finish issue |
| L7 | yes | 701–747, 46; 711 store | Kitchen lit; sign reads; HUD notes 711 | pass with 711 exception |
| L8 | yes | 801–847, 47 | Club Lounge furnished; sign fits | pass |
| L9 | yes | 901–924, 24 | Sky Lounge furnished; sign fits | pass |

## Remaining defects and blockers

1. **Seven stale door/circulation tests** still assert the retired gallery
   plan. The game uses the approved loop; the tests must be rewritten before
   `npm test` can go green.
2. **Suite 711 evidence.** There is no clean 3D close-up of the housekeeping
   door: the slot sits on the east core wall and the attempted camera positions
   filled the frame with the wall. The decision and inventory are proven by the
   plan and tests, but the door shot is still missing.
3. **Sky Terrace finish.** The room is still enclosed by the plate slab and the
   entrance view reads sparse. Additional centre/perimeter daybeds and lamps
   were added in code, but the final visual was not re-captured after the last
   change because the browser stalled during reload.
4. **Furniture fidelity.** Lounge sofas and tables are procedural block forms;
   they are present and lit, but do not match the quality of the lobby atrium
   furniture.
5. **QA presence injection.** `qa.setLocation` still does not tell the
   authority, so a dev teleport can display the previous room label.
6. **Two-player lift ride and physical Android** remain unexecuted.
7. **Full-height outdoor terrace.** The Sky Terrace has no room ceiling but the
   storey plate above is still visible in the doorway view; making it truly
   open requires a slab opening, not a material change.

## Recommendation

Do not merge yet. Rewrite the seven retired-gallery door tests, capture the
housekeeping door and final Sky Terrace view, and run a two-client lift ride on
hardware. Re-run `npx tsc --noEmit`, `npm test` and `npm run build` after those
changes.
