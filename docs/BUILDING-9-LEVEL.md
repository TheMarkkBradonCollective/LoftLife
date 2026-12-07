# LoftLife Grand Resort — the nine-level building

This document records the architectural package, the in-game implementation and
the verification for the nine-level city resort. It replaces the earlier
seven-floor hotel record; the old suite numbers, accounts and door domain are
preserved (see [Backwards compatibility](#backwards-compatibility)).

## 1. The building

| Level | Use | Plate | Height | Contents |
| --- | --- | --- | --- | --- |
| 1 | Public podium | 48 m × 32 m | 6.35 m | Grand entrance, reception, double-height atrium, two lounge clusters, business centre, public restrooms, elevator bank, two stairs, and the four east amenity doors |
| 2 | Entertainment | 44 m × 30 m | 5.2 m | Gaming floor, slot banks, table pit, cashier, poker room, high-limit room, private VIP rooms, Cascade sky lounge, restrooms, storage, elevator lobby |
| 3–8 | Residential suites | 28.8 m × 10.8 m gallery | 3.42 m | 24 m double-loaded suite gallery, suite elevator, housekeeping/linen, ice and vending, emergency stair, and 11 numbered suite entries (10 on Level 7) |
| 9 | Recreation | 44 m × 30 m | open air | 22 m × 14 m resort pool, pool deck, 8 loungers, 4 cabanas, poolside bar, outdoor lounge, changing rooms, restrooms, maintenance, landscaping, lift and stair arrival |

- Building height: 6.35 m lobby + 8 × 3.6 m = **35.15 m**.
- Structural grid: 10 m, 0.6 m square columns.
- Suites: **65** — 54 resident suites on Levels 3–7 and 11 short-stay guest
  rooms on Level 8. Every suite is a 14 m × 14 m (196 m²) private volume.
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
