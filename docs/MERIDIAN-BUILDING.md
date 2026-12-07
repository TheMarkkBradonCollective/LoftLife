# LoftLife Meridian — nine-level city resort

The **LoftLife Meridian** is the canonical building for this project. It replaces
the previous nine-level casino hotel; that building's geometry, wings, builders
and floor plans were deleted rather than extended (see the superseded notice in
[BUILDING-9-LEVEL.md](./BUILDING-9-LEVEL.md)).

Everything below is generated from one module: `shared/resort-architecture.mjs`.
The 3D interiors (`src/game/resort/resortBuilding.ts`), the architectural drawing
set (`scripts/render-architecture-plans.mjs`), the directory and the suite maps
all read the same data, so a plan cannot drift from the building.

## 1. Structure

| Level | Use | Plates | Height |
| --- | --- | --- | --- |
| 1 | Arrival hall, reception, lobby bar, cafeteria, shops, spa, back of house | 4 composite plates | 7.2 m |
| 2 | Gaming floor, sky bar, VIP lounge, arcade, theatre, bowling, stage | 3 composite plates | 5.6 m |
| 3 | 11 suites 301–311 + winter garden | gallery + annex | 3.42 m |
| 4 | 11 suites 401–411 + sky lounge | gallery + annex | 3.42 m |
| 5 | 11 suites 501–511 + atrium void | gallery + annex | 3.42 m |
| 6 | 11 suites 601–611 + south terrace | gallery + annex | 3.42 m |
| 7 | 10 suites 701–710 + housekeeping | gallery + annex | 3.42 m |
| 8 | 11 suites 801–811 + pool-view lounge | gallery + annex | 3.42 m |
| 9 | Rooftop resort: 24 × 16 m pool, cabanas, bar, changing, restrooms, garden | 2 plates | 4.6 m |

Total height 38.4 m. Levels 1 and 2 are deliberately non-rectangular: their
footprints are unions of offset plates, and `validateArchitecture()` rejects any
public floor whose plates collapse to a single near-square box.

### Vertical cores

| Core | Serves | Purpose |
| --- | --- | --- |
| `lift-arrival` | 1–9 | Main lift bank, arrival hall to rooftop |
| `lift-gallery` | 3–9 | Residential gallery lift |
| `stair-atrium` | 1–9 | Atrium feature stair |
| `stair-terrace` | 1–9 | Secondary/emergency stair |
| `stair-gallery` | 3–9 | Gallery stair at the east end |

Core positions are declared once in the plan and consumed by the lift
interaction, the stair transitions and the plan drawings.

## 2. Suites

65 suites, numbered exactly 301–311, 401–411, 501–511, 601–611, 701–710 and
801–811. Suite shells stay 14 × 14 m so the tested interior, door domain and
ownership records keep working; each suite keeps a west entry door onto the
gallery spine and a north bathroom door. Six distinct furniture/layout types are
assigned per suite, so the floors are not 65 identical boxes.

Gallery door spine (unchanged, deliberately): doors at x = −9.2, −4.6, 0, 4.6,
9.2 on both z = ±4.2 walls, plus the east end door at x = 11.96. Level 7's east
end slot is the housekeeping room, which is why it has 10 suites.

## 3. Interface contract for other modules

### Shared data

- `shared/resort-architecture.mjs` — levels, plates, spaces, cores, suite plans,
  room schedule, directory, validation. Legacy export names from
  `shared/hotel-architecture.mjs` are preserved; that file is now a re-export.
- `shared/hotel-door-geometry.mjs` — door coordinates, stand points, lobby door
  table (`LOBBY_EAST_DOOR_Z`), suite door slots. The lobby amenity doors sit on
  the arrival hall east wall at x ≈ 5.86, z = −13, −8, −2, 3, 9; the lobby
  restroom leaf is on the south wall at x = −32.

### Runtime

- `src/game/resort/resortBuilding.ts` — `buildMeridianLobby`,
  `buildMeridianAmenity(id)`, `buildMeridianGallery(floor)`,
  `buildMeridianAnnex(floor)`, `buildMeridianRooftop`. Each returns the same
  handle shape the viewport already used (`interactiveDoors`, `isWalkable`,
  `entrancePos`, door slots/seats), so interaction, multiplayer sync and the HUD
  need no changes.
- `src/game/resort/types.ts` — the shared interior handle types.
- `src/components/RoomViewport.tsx` — consumes the builders; locations remain
  `lobby`, `casino`, `food_court`, `resort-wing`, `offices`, `boutique`,
  `restrooms`, `hallway` (+ floor), `rooftop`, `room`.

### Server and data

No schema change. Suite numbers, door ids (`suite-entry:<number>`,
`suite-bath:<number>`, `lobby:<space>`), room ownership, guest allocation,
permissions, Neon tables, Workers, Durable Objects, voice and multiplayer
channels are untouched by the rebuild. The building is presentation plus
collision; authority still lives in the existing Durable Object/Worker paths.

### Entry points

Guest and city entry now spawn in the arrival hall (`src/App.tsx`), not in a
suite. Suite entry (`entry.kind === 'suite'`) is unchanged.

## 4. Drawings

`npm run plans:render` regenerates, from the plan:

- `docs/architecture/A-00-overview.svg` — stacked overview and core alignment.
- `docs/architecture/A-01.svg` … `A-09.svg` — one plan per level.
- `docs/architecture/A-10-directory.svg` — room schedule.
- `docs/architecture/rooms/A-<number>.svg` — 65 suite plans.
- `docs/architecture/README.md` — index.

## 5. Verification status

Verified:

- `validateArchitecture()` returns no failures (geometry, overlaps, cores,
  suite count, non-square public floors).
- `npm run lint` (tsc --noEmit) clean.
- `npm test` — 389 passing, 0 failing, including door collision, door
  interaction, suite numbering, directory and non-overlap coverage.
- `npm run build` succeeds.
- The lobby scene loads in a real browser with no JavaScript or three.js errors.

Not verified, and not to be reported as done:

- No player walkthrough of all nine floors; lift and stair transitions were
  exercised by their unit tests only.
- No two-client multiplayer session in the new building.
- No physical Android device or mobile-layout session.
- The old outside-world city geometry still exists in `src/game/worldBuilder.ts`
  and is still compiled; it is no longer reachable in normal play (only the
  `?dev=capture-*` capture paths set `location: 'world'`).
- Discord announcements were not sent, because no section has been walked
  through in a live session.
