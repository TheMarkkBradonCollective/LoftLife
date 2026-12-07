# LoftLife Grand Resort — the nine-level building

> **Superseded.** The building described below was retired in the Meridian rebuild.
> The live architecture is defined in `shared/resort-architecture.mjs` and
> documented in [MERIDIAN-BUILDING.md](./MERIDIAN-BUILDING.md); this file is kept
> only as the historical record of the previous building.

This document records the architectural package, the in-game implementation and
the verification for the nine-level city resort. It replaces the earlier
seven-floor hotel record; the old suite numbers, accounts and door domain are
preserved (see [Backwards compatibility](#backwards-compatibility)).

## 1. The building

| Level | Use | Plate | Height | Contents |
| --- | --- | --- | --- | --- |
| 1 | Public podium | 90.4 m × 64.2 m composite (48 × 32 m lobby + wings) | 6.35 m | Grand entrance, reception, double-height atrium, two lounge clusters, business centre, public restrooms, elevator bank, stairs, plus the 44 × 34 m resort wing, 28 × 22 m food court, 21 × 15 m boutique and 22 × 16 m office block |
| 2 | Entertainment | 44 m × 59.1 m composite (44 × 30 m casino + wing) | 5.2 m | Gaming floor, slot banks, table pit, cashier, poker room, high-limit room, private VIP rooms, Cascade sky lounge, restrooms, storage, elevator lobby, plus the 44 × 30 m entertainment wing (arcade, 40-seat theatre, sports bar, sky lounge, dance floor, VIP/karaoke rooms, restrooms, coat check) |
| 3–8 | Residential suites | 28.8 m × 10.8 m gallery | 3.42 m | 28.8 m double-loaded suite gallery, suite elevator, housekeeping/linen, ice and vending, emergency stair, and 11 numbered suite entries (10 on Level 7) |
| 9 | Recreation | 44 m × 30 m | open air | 22 m × 14 m resort pool, pool deck, 8 loungers, 4 cabanas, poolside bar, outdoor lounge, changing rooms, restrooms, maintenance, landscaping, lift and stair arrival |

- Building height: 6.35 m lobby + 8 × 3.6 m = **35.15 m**.
- Structural grid: 10 m, 0.6 m square columns.
- Suites: **65** private 14 m × 14 m (196 m²) volumes on Levels 3–8. Every
  suite can belong to a resident; an unowned suite can be borrowed by one of at
  most **11 concurrent guest stays** (a policy cap, not a room shortage).
- Vertical cores are fixed across every level they serve. The main public lift
  serves Levels 1, 2 and 9; the suite gallery lift serves Levels 3–8; the north
  and south emergency stairs run the full height and the east gallery stair
  serves the residential stack.

## 2. The suite-gallery model

The residential levels are suite **galleries**: a 24 m × 8.4 m double-loaded
corridor with five suite doors on each side and one end suite. Each numbered
door opens into an independent 14 m × 14 m suite that is rendered as its own
interior (the existing suite architecture), so the gallery drawing shows the
corridor, every door centre, the core, the housekeeping and linen rooms, and
the suite entries; each suite has its own detailed plan.

This is the implemented architecture, not a diagram of a hypothetical slab. The
drawings and the in-game geometry use the same numbers from
`shared/hotel-architecture.mjs`, so a plan cannot show a door where the game has
a wall.

## 3. Single source of truth

`shared/hotel-architecture.mjs` owns:

- `LEVELS` — nine levels, plates, heights, spaces and their rectangles.
- `CORES` — lift and stair shafts, their centres and the levels they serve.
- `gallerySpaces(floor)` — the implemented gallery and every suite entry.
- `roomPlanFor(number)` — the 14 m × 14 m suite plan, bathroom, wardrobe, entry
  and furniture layout.
- `roomSchedule()` — the room numbering schedule for all 65 suites.
- `directoryForLevel(number)` and `buildingSummary()` — what the map viewer and
  the directory show.
- `validateArchitecture()` — the structural acceptance check.

`shared/hotel-layout.mjs` owns room numbering and allocation and is consumed by
the architecture module. The map viewer (`BuildingDirectoryModal`), the drawing
generator, the elevator, the corridor builder and the tests all read these two
modules.

## 4. Architectural drawings

All drawings are original, generated from the shared data, pure black and white.

- `docs/architecture/A-00-overview.svg` — building section/elevation.
- `docs/architecture/A-01.svg` … `A-09.svg` — one complete plan per level.
- `docs/architecture/rooms/A-301.svg` … `A-811.svg` — one detailed plan for each
  of the 65 suites.
- `docs/architecture/A-10-directory.svg` — room numbering schedule.
- `docs/architecture/README.md` — index, dimensions and scale notes.

Regenerate with `npm run plans:render`. The script fails its own checks if a
suite is missing a plan or a drawing leaves the plate.

## 5. In-game map system

The game menu's **Building directory** opens an interactive viewer:

- level rail for Levels 1–9, with use and area;
- the black-and-white plan, wheel/pinch zoom, drag pan, +/− and reset;
- clickable rooms with dimensions, kind, door and destination;
- search across spaces and suite numbers;
- every suite opens its own plan;
- a “you are here” marker on the current level;
- optional “Go to level” and “Open my suite” actions.

## 6. Game implementation

- The corridor builder is level-agnostic: `setFloorState(floor, …)` rewrites the
  floor sign, plaques and suite door ids, so Levels 3–8 share one tested
  corridor rather than six copies.
- Level 9 is a new Three.js interior, `src/game/rooftopBuilder.ts`, with real
  collision, sittable loungers and contextual anchors.
- The elevator serves all nine levels: `elevatorStops()` returns Level 9 down to
  the lobby plus the casino, and the panel routes Level 2 to the gaming floor
  and Level 9 to the rooftop.
- The rooftop lift answers from the arrival mat and from a click on its doors,
  so a player cannot be trapped on Level 9.
- Guest access is limited to the Grand Lobby, the casino and the guest level.

## 7. Backwards compatibility

Room numbers are unchanged for every existing resident suite: Suite 402 is still
Level 4, and Levels 3–7 keep their numbers. The short-stay guest floor moved
from Level 2 to Level 8 (guest rooms 801–811); guest stays are temporary by
design. The lobby is Level 1 and the casino is Level 2, so the old “guest floor
2” no longer exists.

## 8. Verification

Run:

```bash
npm run lint          # tsc --noEmit
npm test              # API, doors, hotel layout and the architecture gate
npm run build         # production bundle
node -e "import('./shared/hotel-architecture.mjs').then(m=>console.log(m.validateArchitecture()))"
```

`server/test/hotel-architecture.test.mjs` checks that:

- all nine levels exist and validate;
- every core fits and serves every level it claims;
- the elevator reaches every level from the lobby to the rooftop;
- every residential level has its own gallery and the right number of suites;
- every suite door marker matches the corridor geometry the game builds;
- all 65 suites have a 14 × 14 plan with bathroom, wardrobe and entry;
- the room schedule, directory and game layout agree;
- the lobby, entertainment and rooftop spaces exist;
- all 9 level drawings and all 65 room drawings exist and carry their titles.

## 9. Known limitations

- The lobby, casino and rooftop are single-plate interiors; additional
  amenity rooms described in the wider brief (fitness centre, locker rooms,
  laundry, salon, spa, arcade, theatre) are not yet separate built interiors.
  They are **not** shown on the plans, because the plans describe what exists.
- Functional stair travel is not wired: the stair cores are drawn and built, but
  the lift is the only vertical route that moves the player between levels.
- Multiplayer presence is per interior; the renderer does not yet cull or
  synchronise players per level.
- No live-device (Android/desktop) or multi-client pass was run in this
  environment.

## Phase 2 — completion pass (guest allocation, wings, stairs)

### Guest accommodation no longer reserves a floor

The earlier build gave every short-stay guest one of eleven rooms on Level 8 and left Levels 3–7
for residents. That is no longer true. All 65 suites on Levels 3–8 are ordinary residential
rooms, and a guest borrows any suite no resident owns:

- `guestRoomAllocationOrder()` interleaves the top suite of each residential floor (811, 611, 511,
  411, 311), then the next suite down, so guests are spread across all six floors when the
  building is quiet.
- When Levels 3–7 are fully owned (54 residents), the same order naturally falls through to
  801–811, because those are the only unowned suites. The floor is not reserved by rule; it is
  simply what remains.
- Registration (`server/auth.mjs`, `server/edge-auth.mjs`, `src/cloudflare/worker.ts`) excludes
  live guest rooms, so a resident and a guest can never be assigned the same suite.
- The Cloudflare guest path had still been allocating legacy `2xx` rooms; it now uses the same
  shared allocator and returns the real floor. Guest capacity stays at 11 concurrent stays.
- The guest elevator now offers the lobby, the casino level and the floor holding that guest's
  suite, instead of a fixed "guest floor".

### Level 1 resort amenity wing

New `src/game/resortWingBuilder.ts`, entered from a new lobby east door at z = 1.8. The 44 × 34 m
wing has two corridors joined at both ends and contains, with real fixtures and collision:
fitness centre, spa, beauty salon, community/event room, men's and women's locker rooms,
laundry, wing restrooms, housekeeping, staff offices, management offices, maintenance, storage,
staff break and event/AV store. Twelve interaction anchors and ten seats. All rooms are reachable.

### Level 2 entertainment wing

New `src/game/entertainmentWingBuilder.ts`, entered through a new north doorway in the casino
(glass leaves, header and an ARCADE · THEATRE sign). The 44 × 30 m wing contains the arcade,
grand theatre with raked seating, three private VIP gaming rooms, sports bar & grill, sky lounge,
dance floor/DJ, two karaoke rooms, restrooms and coat check. Nine anchors, 84 seats, collision and
ceremonial doorways.

### Functional stairwells

New `shared/stairs.mjs` defines landings and the flight chain:

```
Lobby (1) ⇄ Casino (2) ⇄ Suite galleries 3 → 4 → 5 → 6 → 7 → 8 ⇄ Rooftop (9)
```

Landings are proximity actions ("Take stairs up/down") in the lobby, casino, every suite gallery
and the rooftop stair core; using one changes level and location, and arriving uses the
destination's normal spawn, so a flight cannot strand a player. `server/test/stairs.test.mjs`
walks the chain up to 9 and back down to 1 and checks every landing is inside its level plate.

### Verification performed

- `npm test`: 371 tests, 0 failures (includes the 4 new stair tests and updated allocation tests).
- `npx tsc --noEmit`: clean.
- `npm run build`: success.
- Browser: signed in as a registered admin, travelled Lobby → Casino → Floor 4 → Floor 8 → Rooftop
  through the building directory. Screenshots in `artifacts/phase2/`: lobby, casino, floor 4,
  floor 8, rooftop, rooftop (isometric), resort wing, entertainment wing, suite plan.
- Wings were viewed in normal isometric play after switching location, not only booted in capture.

### Known gaps after this pass

- The two new wings are not yet drawn into the directory's plans; the directory still shows the
  main plate for Levels 1 and 2. Their 3D interiors exist and are walkable, but the drawing set
  needs two annex sheets before the map can be called complete.
- The rooftop screenshot frames the arrival deck, not the pool itself; the pool is east of the
  elevator and was not captured in a verified view. Geometry is built and covered by the
  architecture test, but this is not visual proof of the pool.
- Stair traversal is unit-tested and the landings are placed, but no automated runtime walk from
  landing to landing was completed.
- Multiplayer was exercised with two simultaneous sessions (presence showed both); a full
  two-player walk through the wings and stairs was not completed.
- Android was not tested on a real device. No emulated mobile run of the new interiors was done.
- Capture mode (`?dev=capture-interior`) boots new interiors in the low first-person camera, so
  its screenshots are not representative; normal play uses the isometric camera.

## Phase 3 — complete maps, building QA and multiplayer verification

### Maps now use the real wing geometry

The Level 1 and Level 2 drawings previously showed only the main plates. They now draw the
implemented amenity wings as first-class architecture, not boxes on top of the old plan:

- `shared/wings.mjs` is the canonical wing data: plate, rooms, entry and access door for the
  Level 1 resort, food-court, boutique and office wings and the Level 2 entertainment wing.
  `src/game/resortWingBuilder.ts` and `src/game/entertainmentWingBuilder.ts` import the same
  arrays for their walls, so a plan cannot disagree with the building.
- `shared/hotel-architecture.mjs` attaches the wings to Levels 1 and 2, returns `plates` and
  `bounds` from the directory, includes wing rooms in `spaces` and validates that every wing
  room is inside its plate and every access door exists.
- The SVG generator and the in-game canvas directory both draw the union bounds and every
  plate, with wing names, access labels and portal-link leaders where a wing is reached by a
  door rather than a shared corridor.
- Room rectangles were corrected to the builders' actual partition walls (resort north
  dividers at −8.5/−0.5/7.5, middle at −8.5/−2.5/3.5/8.5/12.5/16.5, south at −7.5/2.5/11.5;
  entertainment east x 2–22, west x −22 to −2, promenade x −2 to 2, cross corridor z 2.5–4.5,
  service corridor z 9.5–11.5). Scale changed from 1:200 to 1:250 because sheets now show the
  composite bounds.

Level 1 now contains reception, cafeteria/dining, gift and clothing shops, fitness, spa, salon,
community room, men's/women's lockers, laundry, wing restrooms, housekeeping, staff and
management offices, maintenance, storage, break room, AV store, elevators and stairs. Level 2
contains the casino floor, poker, high-limit and VIP rooms, arcade, 40-seat theatre, sports bar,
sky lounge, dance floor, two karaoke rooms, restrooms, coat check, elevators and stairs.
Wing rooms carry compact plan labels (`short`) while the directory keeps the full names.

### Drawings and suite plans

- Regenerated all nine level plans (`A-01`–`A-09`), the overview, directory and README with
  `npm run plans:render`. All 65 suite plans under `docs/architecture/rooms/` were regenerated
  from the same suite geometry; none are generic substitutes. A suite plan contains the 14 × 14 m
  envelope, bathroom and swing door, wardrobe, kitchenette/living furniture, window wall,
  dimensions and schedule.
- New architecture tests cover Level 1 wing rooms, Level 2 casino plus entertainment wing, no
  overlapping wing rooms and every one of the 65 suite rectangles. `server/test/hotel-architecture.test.mjs`
  is 15/15 passing.
- Every level was rendered and inspected (screens below). A-01 was checked for all required
  Level 1 rooms and wing leaders; A-02 for casino and entertainment rooms; A-03–A-08 for the
  gallery, core, suite entries and Level 7 housekeeping end room; A-09 for pool, deck, cabanas,
  bar, changing/restrooms, lift and stair arrival. Title-block/subtitle collisions found in the
  first render were removed.

### Rooftop pool — visual verification and fixes

The rooftop was opened in normal isometric play at Level 9 through the QA doorway bridge, not
just booted in a capture mode. Two real defects were found and fixed in `src/game/rooftopBuilder.ts`:

1. **The pool was invisible in game.** The deck was a solid 44 × 30 m plane, so it covered the
   basin and water; the structural slab under it also capped the pool floor. The deck is now a
   `ShapeGeometry` ring with a hole at the 23 × 15 m pool block (with corrected UVs) and the slab
   is four structural bands around the basin. The tiled floor, basin walls, water, steps and
   coping are now visible from the deck.
2. **Stair landings were offered but unusable.** `getNearbyAction` returned from the lobby,
   hallway and rooftop branches before reaching the stair-landing loop, so only the casino
   landings worked. The loop now runs before every location branch. The casino down landing was
   also inside collision; it moved from (−20.9, −11.4) to the walkable (−19.5, −11.0).

Screens: [pool and deck](../artifacts/phase3/rooftop-pool-deck.png),
[water and cabanas](../artifacts/phase3/rooftop-pool.png),
[bar and loungers](../artifacts/phase3/rooftop-bar.png),
[cabanas, lift and changing pavilion](../artifacts/phase3/rooftop-cabanas.png). Lighting, water,
collision on the deck and the lift/stair arrival were inspected. The changing-room and restroom
interiors were seen from the deck and on A-09 but were not entered.

### Stair walkthrough, both directions

With the action-order fix, the complete chain was exercised in the browser at every landing:
Lobby 1 → Casino 2 → Floor 3 → 4 → 5 → 6 → 7 → 8 → Rooftop 9, then Rooftop → 8 → 7 → 6 → 5 → 4
→ 3 → Casino → Lobby. Each step was triggered from a player placed on the published landing and
the HUD floor label was read after arrival. No transition was stuck, no floor was skipped and the
destination spawn was walkable. Landings are proximity actions, so there is no stairwell door to
jam. Screenshot of a landing prompt: [Lobby stair landing](../artifacts/phase3/stair-lobby-prompt.png).

### Multiplayer

Server-level multiplayer was tested with two authenticated WebSocket sessions, the same protocol
the browser uses. Both clients receive one another's poses in the lobby and in the new
`resort-wing`, `rooftop` and suite-gallery locations, and a floor change is carried in the pose
and snapshot (`floor`). The server previously rejected `rooftop`, `resort-wing` and
`entertainment-wing` as locations and had no floor field, so a rooftop player or a player on
Floor 3 could be merged with someone on Floor 7. `server/realtime.mjs`, `shared/interior-zones.mjs`
and `src/App.tsx`/`src/net/realtime.ts` now carry and filter by floor. New test:
`server/test/multiplayer-acceptance.test.mjs` → "hotel: lobby, rooftop and amenity wings relay
presence and floor changes" (7/7 in that file).

Limitation: two full 3D browser clients were not held open side by side in this environment
(the headless renderer times out when a second WebGL scene is active). The two-session protocol
test proves presence, location and floor relay, but a visual two-avatar walk through the wings is
still the remaining manual check.

### Guest allocation audit

- Eleven is an intentional cap (`MAX_GUEST_ROOMS`), not a lack of suites. At most 11
  concurrent guest stays may exist; each borrows one suite that no resident owns, using
  `guestRoomAllocationOrder()` spread across Levels 3–8. A 12th stay gets HTTP 429.
- Guest and resident allocation both exclude the other's live rooms, so assignments cannot
  collide. Expired guest rows are deleted before allocation and the room is released.
- Guest room ownership is re-derived from the live guest session on every door read, so the guest
  can lock/open their own suite and cannot claim another. Reconnect with the same 12-hour token
  returns the same room.
- New `server/test/guest-capacity.test.mjs` proves the 11-stay cap, unique real suites, correct
  floors, the 429 at capacity and that a resident registered while guests are live is not given
  a guest room.

### Building directory

Verified in the browser: all nine levels are selectable, Level 1 and 2 show both plates and the
wings, scroll/pinch or +/− zoom and drag pan work, room search finds wing rooms (e.g. both
karaoke rooms on Level 2), a suite can be selected and its 14 × 14 m plan opened, and "Go to"
navigates. The directory reads `shared/hotel-architecture.mjs`, which reads `shared/wings.mjs`,
the same data the builders use. Screens:
[Level 2 directory](../artifacts/phase3/directory-level2.png),
[search](../artifacts/phase3/directory-search.png),
[zoom and pan](../artifacts/phase3/directory-zoom.png),
[suite 402 selected](../artifacts/phase3/directory-suite-selected.png).

### Android / narrow viewport

Tested at 390 × 844 CSS pixels in the cloud browser: the lobby and room render, the building
directory opens with horizontally scrollable level cards, the plan area zooms with its controls,
search and the room list scroll, and a suite entry can be selected. Screens:
[390 px room view](../artifacts/phase3/android-lobby.png),
[390 px lobby](../artifacts/phase3/android-lobby-hotel.png),
[390 px directory](../artifacts/phase3/android-directory.png).

Limitations: this was viewport emulation, not a physical Android device. A true mobile-UA
Playwright context loaded the page but its screenshot/renderer timed out at this scene size, so
the dedicated touch HUD and joystick were not visually confirmed in this pass. Desktop rendering
and controls were unchanged by the work in this phase.

### Test results

- `npm test`: **377 tests, 377 pass, 0 fail** (includes 15 architecture tests, 7 multiplayer
  acceptance tests and the new guest-capacity audit).
- `npm run lint` (`tsc --noEmit`): clean.
- `npm run build`: success.
- `npm run plans:render`: 9 level plans, 65 suite plans, overview, directory and README written;
  architecture validation returned no issues.

### Screenshots

- Nine level plans: [A-01](../artifacts/phase3/plans/A-01.png) · [A-02](../artifacts/phase3/plans/A-02.png) ·
  [A-03](../artifacts/phase3/plans/A-03.png) · [A-04](../artifacts/phase3/plans/A-04.png) ·
  [A-05](../artifacts/phase3/plans/A-05.png) · [A-06](../artifacts/phase3/plans/A-06.png) ·
  [A-07](../artifacts/phase3/plans/A-07.png) · [A-08](../artifacts/phase3/plans/A-08.png) ·
  [A-09](../artifacts/phase3/plans/A-09.png)
- Suite plans: [402](../artifacts/phase3/suites/A-402.png) · [701](../artifacts/phase3/suites/A-701.png) ·
  [811](../artifacts/phase3/suites/A-811.png)
- Rooftop: [pool deck](../artifacts/phase3/rooftop-pool-deck.png), [pool](../artifacts/phase3/rooftop-pool.png),
  [bar](../artifacts/phase3/rooftop-bar.png), [cabanas](../artifacts/phase3/rooftop-cabanas.png)
- Directory: [Level 2](../artifacts/phase3/directory-level2.png), [search](../artifacts/phase3/directory-search.png),
  [zoom](../artifacts/phase3/directory-zoom.png), [suite selected](../artifacts/phase3/directory-suite-selected.png)

### Remaining limitations after Phase 3

- Stair flights are represented by landings and travel, not by a modelled enclosed stairwell in
  the lobby/casino/gallery interiors; the rooftop has a visible stair head. The interaction is
  genuine, the shaft geometry is only drawn on the architectural plans.
- Two browser clients with visible remote avatars were not rendered together; the relay is
  verified at the protocol level with two live sessions.
- No physical Android device was available, and the dedicated touch HUD could not be captured in
  the emulated mobile context because the 3D renderer timed out.
- Suite plans reproduce the shared 14 × 14 m suite and furniture template used by every suite;
  they were checked against the in-game suite view and the suite geometry test, not re-surveyed
  suite by suite with a player inside all 65 rooms.
