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
- **Network**: the whole roof is **one shell**, `meridian.l9.roof`, capacity 140.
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
| `meridian.l9.roof` | Roof · Pool, Bar & Lounge | public | 140 | The one shared roof room |
| `meridian.l9.roof-changing` | Changing Rooms | public | 8 | Enclosed, own door |
| `meridian.l9.roof-restrooms` | Rooftop Restrooms | staff | 10 | Enclosed, own door |
| `meridian.l9.roof-plant` | Roof Plant & Maintenance | staff | 10 | Enclosed, own door |
| `meridian.l9.roof-maintenance` | Rooftop Service Store | staff | 10 | Enclosed, own door |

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
| `shellAt(9, x, z)` is `meridian.l9.roof` for pool, bar and lounge points | One scene for the whole deck |
| Roof shell capacity 140, public; four service shells have doors | Shared shell and enclosed rooms |
| Every one of the 467 shells routes to the Roof through exits | Reachability |
| Lobby → Roof map route uses a vertical core | Map and lift agree |
| `validateArchitecture()` and `validateShellRegistry()` are empty | Plan and registry agree |

`npm test`: **618 tests, 618 pass, 0 fail, 0 todo** (613 before this change + 5
roof tests). `npm run check:meridian`, `check:meridian-shells` and `check:docs`
pass; `npx tsc --noEmit` passes.

Not run here, and not claimed: a live two-client browser session on the roof, a
physical phone, and the in-client arrival/exit walk. The cloud preview could not
reach the local guest-session API, so the captures below are rendered from the
real roof builder in a headless preview page, not from a logged-in client.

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
