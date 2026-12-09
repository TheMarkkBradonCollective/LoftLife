# The Meridian — Redesign Master Document

> **Design record.** This document records the redesign rationale. The current building status is
> in [ACCEPTANCE.md](ACCEPTANCE.md); the plan is in [MERIDIAN-BUILDING.md](MERIDIAN-BUILDING.md).

One connected ten-level resort, marketplace and residential building, rebuilt against
`shared/resort-architecture.mjs`. Every number below is read from that module (or from
`shared/hotel-layout.mjs`); the drawings in [`architecture/`](architecture/README.md)
are generated from the same data, and the test suite fails if they disagree.

- **Levels:** 10 — B1, L1, L2, L3, L4, L5, L6, L7, L8, L9
- **Envelope:** 212 m wide × 144 m deep, 48.8 m tall, 9 m column grid
- **Suites:** 281 (256 resident + 24 guest reserve + 1 housekeeping store)
- **Circulation:** 6 lift banks, 4 stairs, 2 escalators
- **Drawings:** `A-00` … `A-09` level plans, `A-10` overview/section, `A-11` directory, 281 suite plans

## 1. Massing and orientation

Orientation is fixed for every drawing and every map:

- **Front (south, +Z):** covered arrival porch, grand entrance, reception, concierge.
- **Centre:** the triple-height atrium, the two atrium lift banks, the atrium stair and
  the B1 escalators.
- **Left (west, −X):** Fashion Hall retail, the Fashion Wing lift and stair, and the
  west residential gallery above.
- **Right (east, +X):** Dining Hall, kitchen and service, the Dining Wing lift and
  stair, and the east residential gallery above.
- **Rear (north, −Z):** spa and back of house on L1, the Garden Gallery and its lift
  and stair, and the guest reserve suites.
- **Underground (−Y):** the Marketplace, 18,632 m², the largest floor in the building.

The plan is a union of overlapping plates, never a rectangle: two 16 m prows project
east and west on the podium, the arrival hall projects south, the spa and garden wings
project north, and the residential floors step back to four narrow galleries.

## 2. Dimensioned plan

Plate rectangles are `{x, z, w, d}` in metres with `x`/`z` at the north-west corner.
Plates overlap by 1–3 m at every seam: a body has a radius, and plates that only touch
leave a band no player can cross.

### Level areas

| Level | Use | Plates | Area (m²) | Clear height | Programme |
| --- | --- | --- | --- | --- | --- |
| B1 (`0`) | Retail | 9 | 18,632 | 5.0 m | Marketplace promenade, Fashion Row, Beauty Row, Home & Living, food hall, arcade, metro concourse |
| L1 (`1`) | Public | 7 | 17,360 | 9.6 m | Arrival porch and hall, atrium, reception, concierge, Fashion Hall, Dining Hall, spa, back of house |
| L2 (`2`) | Entertainment | 5 | 12,960 | 12.0 m | Plus plan: theatre, nightclub, casino, cannabis lounge, arcade, live music, event space, VIP lounge, social bar |
| L3–L8 | Residential | 4 each | 2,476 each | 3.6 m | Four suite galleries, lift lobbies, stair, one residents' annex per floor |
| L9 (`9`) | Recreation | 4 | 10,496 | 5.4 m | 36 × 20 m pool, deck, cabanas, sky lounge, rooftop dining, event deck, garden |

Podium areas deliberately step back with height (B1 > L1 > L2); dimensions are
enforced by `validateArchitecture()`.

### Principal dimensions

| Element | Dimension |
| --- | --- |
| Building envelope | 212 × 144 m (x −106…106, z −72…72) |
| Podium atrium plate | 72 × 56 m |
| Arrival hall | 40 × 30 m, 9.6 m clear, 24 × 10 m porch |
| Atrium void | 40 × 30 m on L1; 28 × 14 m void on L2 with balustrade |
| Public circulation clear width | 3.0–4.0 m in the podium, 6.0 m promenade in B1 |
| Retail unit depth | 6–18 m, frontage 6–16 m |
| Dining unit depth | 8–18 m, kitchen 18 × 8 m |
| Residential gallery (spine) | 176 × 8.4 m, 3.6 m clear |
| Garden Gallery (rear) | 8.4 × 43 m |
| Suite | 14 × 14 m: entry, living, kitchen, bathroom, bedroom, wardrobe |
| Suite door slot pitch | 6.0 m on the central gallery, 6.0 m west/east, 4.0 m rear |
| Lift car / bank | 2.4 × 2.6 m car; 8 × 3 m two-car bank |
| Stair | 4 × 3 m, 1.8 m flights, 0.3 m treads |
| Escalator | 30° flight, 1.2 m wide, B1 ↔ L1 |
| Rooftop pool | 36 × 20 m, 1.4 m deep, real void in the deck |
| Floor-to-floor | 4.05 m typical; 48.8 m overall |

World units are metres; the renderer uses 1 unit = 1 metre, so room plans, door
coordinates and map rectangles share one scale.

## 3. Level programmes

### B1 — The Marketplace (drawing A-00)

Central promenade 6 m wide with seating and installations; **Fashion Row** west
(boutique, shoes, accessories, showroom, display, stock); **Beauty Row** east (salon,
barber, cosmetics, beauty retail, waiting lounge); **Home & Living** rear (furniture
showroom, bedroom, living, kitchen and bath, lighting, design studio); food hall and
cafés; convenience store; rotating vendor stalls; arcade; restrooms; storage, staff
corridors, loading dock and service lift; metro concourse with a fare line. Two
escalators rise to L1; `lift-atrium-north`, `lift-atrium-south`, `lift-west`,
`lift-east`, `lift-rear` and `lift-service` all stop here.

### L1 — Grand Lobby (drawing A-01)

Covered porch and 24 m grand entrance into a 40 × 30 m arrival hall; reception and
concierge; information and luggage; lounge and bar; triple-height skylit atrium with
the Meridian centrepiece; **Fashion Hall** west with its storefront wall and 4 m
opening, stock, staff and restrooms; **Dining Hall** east with restaurant, food hall,
café, bar, terrace, kitchen, cold kitchen, storage; **spa** and **back of house**
north (security, management, operations, staff facilities, maintenance); public
restrooms west of the arrival hall; two prows. The floor is one scene: 53 spaces on
seven plates.

### L2 — Casino & Entertainment (drawing A-02)

Gaming floor with 24 social tables and slot banks (no wagering), cashier and
cage, sky bar, high-limit salon, poker room; arcade and competition area; nightclub
with dance floor, DJ stage and booths; music venue and event space; VIP salons; game
operations, offices, storage and service. The atrium void over L1 is balustraded.

### L3–L8 — Residential district (drawings A-03…A-08)

Each floor has four galleries (central 11 door slots, west 12, east 12, rear 12) and
47 doors, except L7 which has 46 plus the housekeeping store. Every suite has a 14 ×
14 m plan with entry, living, kitchen, bathroom, bedroom and wardrobe; two lift banks
(west, east) plus the rear bank; the full-height west, east and rear stairs; atrium
overlook at the spine; and a different residents' annex per floor (winter garden,
library, fitness, sky terrace, housekeeping, club lounge).

### L9 — Rooftop resort (drawing A-09)

36 × 20 m pool with a real opening in the deck, sun deck with loungers, six cabanas,
pool bar, changing rooms and restrooms, central arrival with the rear lift and stair,
sky lounge and viewing terrace west, rooftop dining and social lounge east, event deck
and garden north, balustrades and planters throughout.

## 4. Vertical circulation

| Core | Type | Serves | Notes |
| --- | --- | --- | --- |
| `lift-atrium-north` | Lift, 2 cars | B1, L1, L2, L9 | Main public bank; the L1 lift lobby trigger is at (−6, −22) |
| `lift-atrium-south` | Lift, 2 cars | B1, L1, L2 | Arrival-side bank beside the porch |
| `lift-west` | Lift, 2 cars | B1–L8 | Fashion Wing; serves every residential floor |
| `lift-east` | Lift, 2 cars | B1–L8 | Dining Wing |
| `lift-rear` | Lift, 2 cars | B1–L9 | Garden Wing; the rooftop's second access |
| `lift-service` | Service lift | B1, L1, L2 | Back of house, loading |
| `stair-west` | Stair | B1–L9 | Full height |
| `stair-east` | Stair | B1–L9 | Full height |
| `stair-rear` | Stair | B1–L9 | Full height |
| `stair-atrium` | Stair | B1, L1, L2 | Podium stair |
| `esc-west`, `esc-east` | Escalator | B1 ↔ L1 | Real flights, walkable landings |

Guests may use B1, L1, L2 and their own suite floor; everything else is refused with
a message. Every core is validated to sit inside every plate of every level it claims.

## 5. Capacity

| Measure | Value |
| --- | --- |
| Door slots per residential floor | 47 (46 on L7) |
| Suites | 281 |
| Resident-allocation suites | 256 |
| Guest reserve rooms | 24 — 336–347 and 436–447 |
| Housekeeping stores | 1 — the L7 slot 9 position, door id `hallway:housekeeping:7` |
| Suite range labels | `301 – 347`, `401 – 447`, …, `801 – 847` |
| Old capacity | 65 suites, 11 doors per floor, one corridor |

Allocation is unchanged in behaviour: residents take the lowest free real suite in
`hotelRoomAllocationOrder()`, skipping the 24 reserve rooms; guests take the reserve
in order and never collide with a resident. Existing numbers 301–311 … 801–811 are
preserved byte for byte, so previously saved rooms and ownership still resolve.

## 6. Navigation and maps

`shared/building-map.mjs` builds one map per level from the same plates, so a room on
the map exists in the scene. Scenes: `lobby` (L1), `marketplace` (B1), `casino` (L2),
`hallway` (whole residential floor), `rooftop` (L9), plus the legacy wing aliases
(`boutique`, `food_court`, `offices`, `resort-wing`, `restrooms`,
`entertainment-wing`) that now draw subsets of the same floors. The map exposes a
building overview (`A-10`), level directory (`A-11`), lift/stair/escalator directory,
restrooms, shop and venue lists, room-number search and privacy-aware suite plans.
B1 is a first-class level in routing: `addPoint` no longer drops level `0`, so a route
between the arrival hall and the marketplace keeps its basement points.

## 7. Preserved and migrated systems

| System | Status | Notes |
| --- | --- | --- |
| Suite numbers and ownership | Preserved | 301–311 … 801–811 unchanged; additive numbers up to x47 |
| Guest allocation | Preserved, bounded | Same borrow/return flow; cap is now 24 reserve rooms |
| Room persistence and saved designs | Preserved | Suite scene, furniture and decor code untouched |
| Multiplayer identity and presence | Preserved | Realtime location allowlist extended with `marketplace` |
| Door domain (locks, bells, permissions) | Preserved, migrated | Shared geometry now generates 47 hallway slots and 7 lobby doors; housekeeping is L7-only |
| Lobby amenity scenes | Migrated | L1 is one scene; the old wing scenes remain reachable aliases for map compatibility |
| Elevators | Migrated | Stop list is `9…2, L, B1`; the modal, guest rules and arrival handler accept `B1` |
| Stairs | Migrated | Lobby↔casino↔galleries↔roof retained; added lobby↔marketplace escalator link |
| Player spawn | Migrated | Login now resolves the suite or guest room and spawns inside it |
| Clothing and furniture shops | Preserved | Storefront anchors inside the new halls open the existing catalogues |
| Existing tests | Updated | 43 suites rewrote the old nine-level/65-suite assumptions; no assertion was deleted |

## 8. Quality assurance — actual results

Environment: Linux cloud workspace, Node 24, no browser or GPU available.

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| Test suite | `node --test server/test/*.test.mjs` | Pass, exit 0 (all files) |
| Production build | `npm run build` | Pass, `dist/` written |
| Architecture validation | `validateArchitecture()` | `[]` (0 problems) |
| Map validation | `validateBuildingMap()` | 0 problems |
| Drawing set | `node scripts/render-architecture-plans.mjs` | 10 level sheets, 281 suite plans, overview, directory, README |

Behaviour covered by tests: every level loads and is reachable; lift, stair and
escalator chains; every suite door's approach is walkable, open and shut; closed
leaves block the threshold only; lobby doors route around furniture; B1 is routable;
maps match plates; suite privacy, guest reserve and staff-only rooms; spawn-in-room
resolution; guest cap and reuse; 281 suite plans.

Not verified: the building was not opened in a browser. There is no GPU in this
environment, so nothing here claims that the scene renders correctly, that controls
feel right, or that frame rate is acceptable on desktop or mobile.

## 9. Known limitations and remaining work

1. **No visual QA.** Geometry is verified structurally, by walkability and by generated
   plans, not by looking at it. Facade, material balance and lighting need a pass in a
   browser.
2. **Podium scene size.** L1 is one 17,360 m² scene with about 50 spaces. It is the
   heaviest scene in the building; if profiling shows a problem, split the east Dining
   Hall into its own scene using the existing `food_court` alias, which is already wired.
3. **Gallery scenes are per floor.** Each residential floor is a separate scene, so two
   players on different floors do not see each other; this is intentional.
4. **Casino games are social only.** The tables, arcade and slots are interaction
   anchors, not simulated games; no wagering exists by design.
5. **B1 is reached by escalator, lift or stair from L1 only.** There is no direct city
   entrance to the marketplace; the metro concourse is decorative.
6. **Suite interiors are the existing room scene.** The new 14 × 14 m plan is reflected
   in the floor drawings and door geometry; the in-room furniture system is unchanged,
   so a suite's interior does not yet gain rooms the old scene lacked.
7. **Drawing text needs fonts.** The SVG sheets carry text, but this host has no fonts
   installed, so PNG previews show geometry only.
8. **No new automated visual tests.** The suite covers behaviour and data consistency,
   not pixels.


---

## Approved design update — L1 open-floor room architecture

**Decision:** Floor 1 is organised as five primary networked rooms: the Grand Atrium plus four halls. This is the approved design direction and supersedes the older L1 description of one monolithic scene or multiple small circulation shells. The current architecture module and generated drawings have not yet been changed; implementation and regenerated drawings remain follow-up work.

### Five primary rooms

1. **Grand Atrium** — its own independent room shell at the centre of L1.
2. **Fashion Hall** — its own independent room shell.
3. **Dining Hall** — its own independent room shell.
4. **Entertainment Hall** — its own independent room shell.
5. **Lifestyle Hall** — its own independent room shell.

The four halls connect directly to the Grand Atrium through broad, obvious openings. They are separate networked spaces, but the architecture must read as one continuous, open public floor. Do not insert enclosed corridors, maze-like partitions, or full-height walls merely to mark shell boundaries. Use open sightlines, generous circulation, consistent floor continuity, ceiling transitions, lighting, signage, flooring details and architectural landmarks to make each hall legible.

### Hall destinations and sub-room shells

Each hall is a large open public room containing a collection of destinations arranged primarily along its perimeter walls. Destinations are entered from the hall and can each resolve to their own independent room shell. Examples include:

- **Fashion Hall:** clothing boutiques, shoe stores, accessories, beauty retail, salons and fitting destinations.
- **Dining Hall:** restaurants, cafés, food counters, food-court seating and individual dining venues.
- **Entertainment Hall:** arcade, game rooms, activity spaces, event venues and social attractions.
- **Lifestyle Hall:** home and living stores, convenience retail, specialty shops and service destinations.

The destination list is expandable; these examples do not limit future tenant or venue additions. The hall remains open even when its destinations are separate shells.

### Creative wall entrances

A destination entrance must not default to a plain single door. Design entrances to suit the destination and its frontage, using options such as open storefront portals, recessed glass entries, broad double doors, framed archways, illuminated portals, display-window openings, branded feature entrances or other distinctive architectural treatments. Keep the entrance and threshold clear and readable from the hall. Doors remain where the design calls for them; not every destination requires a door leaf.

### Multiplayer and transition rules

- The Grand Atrium and each of the four halls have separate shell identities and occupancy.
- Each individually enterable destination has its own shell identity and occupancy.
- A player crossing an intentional hall-to-hall opening transitions between the corresponding primary shells.
- A player entering a destination transitions from the hall shell into that destination shell.
- Exiting a destination returns the player to the hall outside the same entrance used to enter.
- Shell boundaries are logical multiplayer boundaries, not a reason to add physical walls that close the open plan.
- Do not create a separate server or city instance for each room; all shells remain locations within the same Meridian city instance.

### Vertical circulation — building-wide direction

Remove all staircases and escalators from the final Meridian design, on every level. Elevators are the only vertical transportation. Reclaim the former stair and escalator footprints for usable floor area, amenities, circulation or services as appropriate. Retain and coordinate the elevator banks; do not replace stair/escalator footprints with new vertical circulation types.

### Drawing and implementation requirements

The revised L1 drawing must show the central Grand Atrium and four connected open halls as five clearly identified primary shells, plus wall-fronted destination entrances and their labels. It must distinguish logical shell boundaries from physical walls. The drawing set, directory, map, shell registry, room transitions and architecture validation must ultimately derive from the revised canonical plan. Until those code and drawing updates are completed, this is an approved design decision, not a claim that the current game already behaves this way.
