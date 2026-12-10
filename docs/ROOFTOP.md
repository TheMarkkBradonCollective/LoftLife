# LoftLife Meridian — the Roof (R)

**Assignment 5 delivery.** The rooftop of the Meridian: pool, bar and large
lounge as one shared destination on one square plate.

| Item | Value |
| --- | --- |
| Designation | **R** |
| Level | `LEVEL_ROOFTOP` = 9 in the level stack; label and code `R` |
| Footprint | one square plate, **124.0 m × 124.0 m** (15,376 m²) |
| Above | the Residences (L3–L8) |
| Access | **Bank A only** — the main L1 lift (`lift-atrium-north`), 4 cars |
| No other route | Bank B, the rear lift and the stairs stop at L8 |
| Height | 5.4 m storey; open to the sky |

The Roof is the top of the Meridian. Its plate, perimeter, pool and bar read
from the same module the interiors, the exterior, the drawings, the map and the
directory read: `shared/resort-architecture.mjs`. Because the Roof is a separate
level after the Residences, the lift panel shows it as **Roof (R)**.

L9 is not built in this assignment. The Roof is the tenth level of the ten-level
built stack (Lower Level, L1, L2, L3–L8, Roof).

## 1. The one shared room

The approved plan puts the **pool, the bar and the large lounge in one big
room**. This implementation keeps that promise at every layer:

- **Plan**: the level's first space is `roof`, a 124 × 124 m outdoor room. Every
  other named rectangle on the level is a `subZone` of it — a place name for the
  map, the directory and the geometry, not a separate room.
- **Network**: the whole roof is **one shell**, `meridian.r.roof`, capacity 140.
  A player at the pool, at the bar and in the lounge is in the same scene: they
  see each other, hear each other, share the seats and the same chat.
- **Geometry**: one deck, one pool, one bar, one lounge, built in one pass.
- **Only four enclosed rooms** are separate shells: changing rooms, restrooms,
  roof plant and the service store.

## 2. Zones on the plate

Coordinates are level-local metres (`x, z` at the north-west corner).

| Zone | Plan id | Rect (x, z, w, d) | What it is |
| --- | --- | --- | --- |
| Roof | `roof` | −62, −62, 124, 124 | The whole shared room |
| Lift arrival | `roof-arrival` | −16, −21, 30, 13 | Bank A court, canopy, arrival mat and sign |
| Rooftop bar | `roof-bar` | −16, −36, 24, 11 | Back-to-back with Bank A, beside the pool |
| Sky pool | `roof-pool` | 16, −47, 36, 20 | 36 × 20 m, 1.4 m deep, tiled, lit |
| North pool deck | `roof-deck-north` | 16, −53, 36, 6 | Loungers, two sail shades |
| South pool deck | `roof-deck-south` | 16, −27, 36, 6 | Loungers, pool access |
| West pool deck | `roof-deck-west` | 10, −47, 6, 20 | Loungers, walk between bar and water |
| East pool deck | `roof-deck-east` | 52, −47, 6, 20 | Loungers, walk to dining |
| Private cabanas | `roof-cabanas` | 16, −21, 36, 8 | Six cabanas with daybeds and drapes |
| Rooftop lounge | `roof-social-lounge` | −58, −34, 42, 34 | The large lounge: fire seat, sofas, communal table, lounge bar |
| Sky lounge | `roof-sky-lounge` | −58, 0, 42, 18 | Quieter seating and views |
| Viewing terrace | `roof-viewing-terrace` | −58, 20, 26, 20 | Fire bowl, benches, skyline |
| Sky garden | `roof-garden` | −28, 20, 42, 20 | Planters, palms, gravel walk, benches |
| Rooftop dining | `roof-dining` | 36, −21, 22, 18 | Four tables, sixteen chairs |
| Event deck | `roof-event-deck` | 36, −1, 22, 24 | Stage, truss, backdrop lights |
| Changing rooms | `roof-changing` | −58, 44, 10, 8 | Enclosed, own door and shell |
| Restrooms | `roof-restrooms` | −46, 44, 10, 8 | Enclosed, own door and shell |
| Roof plant | `roof-plant` | 16, 40, 20, 14 | Enclosed plant room, HVAC units |
| Service store | `roof-maintenance` | 40, 30, 14, 10 | Enclosed service store |

Between the arrival court and the garden sits the **palm court**: four planters
with 6 m palms and a row of benches, so the walk from the lift to the lounge is a
place, not a corridor.

## 3. Built environment

| Requirement | How it is built |
| --- | --- |
| Complete rooftop geometry | One 124 × 124 m teak deck on a structural plate, square to the envelope, with the pool cut through both |
| Pool | 36 × 20 m basin, tiled wall and floor, lit water, coping rim, three entry steps, lane markers, four underwater lights |
| Pool deck and seating | Stone promenade ring, north/south/west/east decks, 24 sun loungers, two sail shades |
| Cabanas | Six cabanas: canopy, posts, back drape, daybed with mattress, service anchor |
| Lounge furniture | Fire seat with amber glow and rug, eight sofas, side tables and lamps, nine-metre communal table, lounge bar with seven stools, three planters |
| Landscaping | Sky garden with four kerbed beds, two palms, shrubs, gravel walk and three benches; palm court; lounge planters |
| Palm trees | Procedural palms: ringed leaning trunk, eleven arching fronds, coconuts |
| Ambient lighting | Festoon strings over the lounge, garden and cabanas; six bar pendants; bollard uplights round the promenade; pool lights; event truss lamps |
| Social gathering areas | Lounge fire seat, communal table, garden benches, dining tables, event deck, cabana row |
| Safety boundaries and railings | Perimeter glass balustrade with bronze posts every 3 m, bronze handrail cap, planter rail and a walkable edge check that blocks the last half metre; the pool is a blocker for walking |
| Connected to the architecture | Plan-derived rects, the existing lift bank builder, the existing shell registry, map, directory and lift panel |
| Looks like the top of the building | The exterior draws the same plate, rail and parapet from the same module (`src/game/meridianExterior.ts`) |

## 4. Shell and interaction inventory

### Shells

| Shell id | Name | Access | Capacity | Role |
| --- | --- | --- | --- | --- |
| `meridian.r.roof` | Roof · Pool, Bar & Lounge | public | 140 | The one shared roof room |
| `meridian.r.roof-changing` | Changing Rooms | public | 8 | Enclosed, own door |
| `meridian.r.roof-restrooms` | Rooftop Restrooms | staff | 10 | Enclosed, own door |
| `meridian.r.roof-plant` | Roof Plant & Maintenance | staff | 10 | Enclosed, own door |
| `meridian.r.roof-maintenance` | Rooftop Service Store | staff | 10 | Enclosed, own door |

Registry total: **467 shells** (was 483; the Roof went from 21 zones to one
shared shell plus four service rooms). `npm run check:meridian-shells` writes
`docs/meridian-shells.json` and passes.

### Interactions

Fourteen proximity anchors (`RooftopAnchor`), all inside the shared roof shell:

| Anchor | Prompt | Effect |
| --- | --- | --- |
| `roof-bar` | Order a drink by the pool | Restores thirst (drink service) |
| `roof-social-lounge-bar` | A quieter drink in the lounge | Restores thirst |
| `roof-dining` | Reserve a table above the city | Restores hunger (meal service) |
| `roof-pool` | Swim above the city | Pool interaction |
| `roof-cabanas` | A daybed, shade and pool service | Cabana booking |
| `roof-social-lounge` | Settle in with a drink above the city | Social lounge |
| `roof-sky-lounge` | Look out over the city | Viewing |
| `roof-viewing-terrace` | Warm up by the fire and watch the skyline | Social |
| `roof-garden` | Walk the palm garden above the city | Social |
| `roof-event-deck` | Host a rooftop gathering | Event |
| `roof-changing` | Change before a swim | Enclosed room |
| `roof-restrooms` | Rooftop restrooms | Enclosed room |
| `roof-plant` | Staff only | Enclosed room |
| `roof-maintenance` | Staff only | Enclosed room |

**94 seats** across eleven kinds: bar stool ×6, lounge bar stool ×7, cabana
daybed ×6, sun lounger ×24, lounge sofa ×11, communal table ×8, sky lounge sofa
×4, terrace bench ×3, garden bench ×3, court bench ×6, dining chair ×16.

### Lift

| Item | Value |
| --- | --- |
| Bank | A — `lift-atrium-north`, the main L1 bank |
| Cars on the roof | 4 (one bank group, `ElevatorBank`) |
| Arrival point | `roof-arrival`, just south of the doors, with a canopy, mat and lit sign |
| Departure | The same doors: the roof has no other vertical route |
| Panel | Roof (R) is the top stop: `Pool · Bar · Lounge · Cabanas · Sky garden` |

## 5. Map and directory

- `shared/building-map.mjs` labels the floor `Roof · Pool, Bar & Lounge` and keeps
  `roof-arrival` as the anchor space. The map draws the real 124 × 124 plate and
  every named zone.
- `directoryForLevel(9)` lists the roof zones with zero suites.
- `src/components/BuildingDirectoryModal.tsx` names the level `The Roof (R)` and
  the button `Go to the Roof`.
- The HUD shows `The Roof` and `Roof (R) · Pool, bar & lounge`.

## 6. Multiplayer

Automated, on the real plan and registry (`server/test/rooftop.test.mjs`,
`server/test/meridian-multiplayer.test.mjs`, `server/test/meridian-shells.test.mjs`):

| Test | What it proves |
| --- | --- |
| Roof is level R, one 124 × 124 plate | Footprint and designation |
| Every roof zone sits on the plate | No geometry off the slab |
| Pool, bar, lounge, decks, cabanas, garden present | Programme complete; bar within 1.6 m of Bank A |
| Bank A is the only lift; no stair reaches the Roof | The approved vertical rule |
| `shellAt(9, x, z)` is `meridian.r.roof` for pool, bar and lounge points | One scene for the whole deck |
| Roof shell capacity 140, public; four service shells have doors | Shared shell and enclosed rooms |
| Every one of the 467 shells routes to the Roof through exits | Reachability |
| Lobby → Roof map route uses a vertical core | Map and lift agree |
| `validateArchitecture()` and `validateShellRegistry()` are empty | Plan and registry agree |

`npm test`: **619 tests, 619 pass, 0 fail, 0 todo**. `npm run check:meridian`,
`check:meridian-shells` and `check:docs` pass; `npx tsc --noEmit` passes.

### Runtime QA (live client and live gateway)

Run against the real Vite client, the real API (`server/index.mjs`) and the real
time gateway on this machine, signed in as a guest:

| # | Check | Result |
| --- | --- | --- |
| 1 | Guest signs in, lobby → Roof by the lift panel / directory | **Pass** — lift transition, arrival at Bank A |
| 2 | In-client screenshots of the roof | **Partial** — arrival, ride and a deck view captured; see below |
| 3 | Pool, bar and lounge are one room | **Pass** — `shellAt()` returns `meridian.r.roof` for all three; the room banner read `Roof · Pool, Bar & Lounge · 4/140 here` |
| 4 | Two clients see each other and share room state | **Pass at the gateway level** — two guest sockets joined the roof (count 2 → 3 with the browser present), each saw the other's pose in the same shell, presence reported the same count. A second GUI client cannot run in this preview (new browser contexts are 403), so the second client was a real WebSocket client, not a second rendered window |
| 5 | Enter and exit all four service rooms | **Pass** — changing, restrooms, plant and maintenance each returned `shell_state` with one exit back to `meridian.r.roof`, and the exit worked; a guest is refused the staff rooms (`shell_forbidden`) |
| 6 | Bank A can reach the Roof and Bank B cannot | **Pass** — plan and lift module: only `lift-atrium-north` serves level R; Bank B, the west and rear lifts stop at L8; no stair landing and no top stair flight |
| 7 | Physical Android device | **Not run** — no device and no emulator on this machine |
| 8 | Shell id uses `R`, not `L9` | **Pass** — `levelTag(9)` is `r`, every roof shell id starts `meridian.r.`, `levelFromTag('l9')` is `null` |

QA runtime script: 40/40 checks passed against the running gateway
(`.tmp/qa-roof-runtime.mjs`, not part of the delivery).

### Defects found by runtime QA and fixed

| Defect | Cause | Fix |
| --- | --- | --- |
| Guests could not reach the Roof at all | The guest lift allow-list named only Lobby, B1, Casino and the guest suite | `guestElevatorStops()` and the client allow-list now include the Roof |
| The residential stair still reached the Roof | `STAIR_POINTS.rooftop` had a down landing and Level 8 had an up flight | Removed both; the Roof is Bank A only, and the tests assert it |
| The Roof registered as `L9` on the wire | `levelTag(9)` returned `l9` | Tag is `r`; `l9` no longer parses |
| The map and directory said “Level 9” for the Roof | Map rail, plan caption, map header and the lift transition printed the raw number | All read `R` / `Roof (R)` |
| The roof could not be captured in the client | The capture effect pulled every non-lobby shot back into the guest suite | `roof*` shots keep the rooftop location |
| The arrival view was blocked by the lift canopy | A 14 × 6 m canopy at 3.7 m filled the camera | 9 × 3.2 m canopy at 4.8 m, smaller sign |
| B1 showed as “Suites 001–011” in the directory | The default label in the floor rail | B1 reads “The Marketplace (B1)” |
| The roof chat/room banner showed the wrong count after re-entry | QA script compared a fixed count | Test fixed; server behaviour was correct |

### Final QA corrections (second round)

| # | Item | Result |
| --- | --- | --- |
| 1 | Walk pool, bar, lounge, cabanas, arrival court | **Partial** — the character reached the Roof and walked on the deck (server positions moved from `-1, -14.5` to `-6.4, -20.9` and, in an earlier run, to `30, -23.2`), but movement input stopped when the preview socket dropped into “Reconnecting…”. A full tour with a picture at each area is **outstanding** |
| 2 | Plan caption overlap | **Fixed** — the caption is one short line (`LEVEL R` / `ROOF`) on the left and the plate note is right-aligned on the same baseline, so the two cannot collide. At 390 × 844 the sheet is too short for a title block, so the caption is left out there and the header carries `Roof (R)` |
| 3 | Map header after the label fix | **Pass** — header `Roof · Pool, Bar & Lounge · Roof (R)`, rail badge `R`, plan chip `ROOF (R)`, no “Level 9” anywhere |
| 4 | Multiplayer visual check | **Not verified visually** — the preview refuses a second browser context (403), so a second rendered client cannot be launched here. Gateway-level co-presence stays as proven by the 40 runtime checks |
| 5 | Android device | **Outstanding** — no device and no emulator on this machine |
| 6 | Regression | **Pass** — `npx tsc --noEmit`, 619/619 tests, `check:meridian`, `check:meridian-shells`, `check:docs`, `check:interior-design`, and 40/40 live runtime checks |

### Still open

- The character walkthrough of every named roof area, with a client picture at
each, is not complete. The three “area” pictures in section 7 are renders of the
roof builder, not client frames.
- A second rendered browser client and a physical Android device (portrait and
landscape) are not tested.
- `?dev=capture-interior&shot=roof-*` keeps the client on the Roof now, but the
scripted pose does not move the avatar, so capture mode cannot stand in for the
walkthrough yet.

## 7. Screenshots

Desktop (1600 × 900) and phone (390 × 844), rendered from
`buildMeridianRooftop()`.

![The sky pool](screenshots/roof-pool-desktop.png)

![The rooftop bar, back to back with Bank A](screenshots/roof-bar-desktop.png)

![The large rooftop lounge](screenshots/roof-lounge-desktop.png)

![The whole roof](screenshots/roof-overview-desktop.png)

![The pool on a phone](screenshots/roof-pool-phone.png)

![The bar on a phone](screenshots/roof-bar-phone.png)

![The lounge on a phone](screenshots/roof-lounge-phone.png)

### Real client frames (logged-in guest, live gateway)

![Riding Bank A to the Roof](screenshots/runtime-roof-lift-ride.png)

![Arrived at the Roof, Bank A doors behind](screenshots/runtime-roof-bank-a-arrival.png)

![Walking the deck after arrival](screenshots/runtime-roof-deck-walk.png)

![The building map on the Roof: rail badge R, header Roof (R), caption LEVEL R / ROOF](screenshots/runtime-roof-map.png)

![The same map at 390 × 844: header Roof (R), badge R, no caption over the plan](screenshots/runtime-roof-map-phone.png)

These are the actual game client, not the preview page. The map frames were
re-shot after the label and caption fixes: the header reads `Roof · Pool, Bar &
Lounge · Roof (R)`, the rail badge is `R`, and the caption is `LEVEL R / ROOF`
with `PLATE · CLG 5.40 m` on the right of the same baseline.

The four client capture shots (`roof`, `roof-pool`, `roof-bar`, `roof-lounge`)
stay in `src/App.tsx` and `src/components/RoomViewport.tsx` for a normal
`?dev=capture-interior&shot=roof-pool` session with the API running.

## 8. Files changed

| File | Change |
| --- | --- |
| `shared/resort-architecture.mjs` | Roof level: label/code `R`, one 124 × 124 plate, new zone set, Bank A only, stairs and rear lift stop at L8, roof validation |
| `shared/meridian-shells.mjs` | Roof is one shared shell; `subZone` spaces are not shells; roof lift exits; level label `R`; roof capacity |
| `shared/presence.mjs` | Unchanged — one shell already means one scene |
| `shared/hotel-layout.mjs` | Floor purpose and lift stop name the Roof (R) |
| `shared/building-map.mjs` | Roof floor label |
| `shared/meridian-room-design.mjs` | Roof design override keyed to the shared shell |
| `src/game/resort/resortBuilding.ts` | New roof builder: deck, pool, bar, lounge, cabanas, garden, terrace, dining, event deck, service rooms, palms, lighting, rail, 94 seats, 14 anchors |
| `src/App.tsx` | Roof labels and hints; four roof capture shots |
| `src/components/RoomViewport.tsx` | Capture avatar positions for the three roof views |
| `src/components/BuildingDirectoryModal.tsx` | The Roof (R) in the directory |
| `server/test/rooftop.test.mjs` | **New** — five roof tests |
| `server/test/meridian-*.test.mjs`, `hotel-architecture.test.mjs` | Registry count, roof shell ids, roof circulation expectations |
| `docs/meridian-shells.json` | Regenerated, 467 shells |
| `README.md`, `docs/MERIDIAN-BUILDING.md`, `docs/MERIDIAN-SHELLS.md`, `docs/WHOLE-BUILDING-ARCHITECTURE.md`, `plan.md` | Shell count, level stack, roof access and built status |
| `docs/screenshots/roof-*` | **New** — seven captures |
| `docs/ROOFTOP.md` | **New** — this report |

Nothing is deployed or merged. The change is committed on the assignment branch
only (`freebuff/ed676f5fc388f183e98febeb`) as the tip commit *Build the Meridian
Roof (R) as one shared pool, bar and lounge*; the delivery message names its
hash.
