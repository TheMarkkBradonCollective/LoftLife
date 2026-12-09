# LoftLife Meridian — ten-level city resort

The **LoftLife Meridian** is the canonical building for this project: one connected
ten-level resort, marketplace and residential building on a 212 × 144 m envelope.
It replaces the previous casino hotel, whose single 24 m gallery
and single lift per interior could not serve a building of this footprint.

Everything below is generated from one module: `shared/resort-architecture.mjs`.
The 3D interiors (`src/game/resort/resortBuilding.ts`), the architectural drawing set
(`scripts/render-architecture-plans.mjs`), the building directory, the maps and the
tests all read the same data, so a plan cannot drift from the building.

- Full master document: [MERIDIAN-REDESIGN.md](./MERIDIAN-REDESIGN.md)
- Research and decision log: [MERIDIAN-RESEARCH.md](./MERIDIAN-RESEARCH.md)
- Drawing set: [architecture/README.md](./architecture/README.md)
- Superseded notice: [BUILDING-9-LEVEL.md](./BUILDING-9-LEVEL.md)

## Structure

| Level | Use | Plates | Area | Height |
| --- | --- | --- | --- | --- |
| B1 (`0`) | Marketplace: Fashion Row, Beauty Row, Home & Living, food hall, arcade, metro | 9 | 18,632 m² | 5.0 m |
| L1 (`1`) | Arrival porch and hall, atrium, reception, Fashion Hall, Dining Hall, spa, BOH | 7 | 17,360 m² | 9.6 m |
| L2 (`2`) | Gaming floor, arcade, poker, nightclub, music venue, VIP salons, events | 4 | 14,080 m² | 7.2 m |
| L3–L8 | Four suite galleries, lift lobbies, stair, one residents' annex per floor | 4 each | 2,476 m² | 3.6 m |
| R (`9`) | Roof: pool, bar and large lounge as one shared destination, decks, cabanas, garden, terrace, service rooms | 1 square plate | 15,376 m² | 5.4 m |

Building height 48.8 m, floor-to-floor 4.05 m, 9 m column grid.

## City exterior

The building the player walks up to is built by `src/game/meridianExterior.ts` from
`CITY_LAYOUT.hotelWings`, which lays three wings on the hotel's own city blocks:

| Wing | Street-space width | Depth | Roof | Programme |
| --- | --- | --- | --- | --- |
| West | 29.3 m | 23.4 m | 40.2 m | Fashion wing, steps back above L7 to a planted terrace |
| Central | 31.2 m | 23.4 m | 43.8 m | Arrival portal, atrium lantern, pool deck, cabanas |
| East | 24.1 m | 23.4 m | 36.6 m | Dining wing, cantilevers 2.6 m over the pavement above L7 |

The three wings span 112.2 m across the precinct, are joined at L2 and L9 by glazed
galleries that bridge the two retained streets, and share one arrival line on the
north edge, facing the civic plaza across 28th Street. Storey heights are the plan's
stack: 0–9.6 glazed podium, 9.6–16.8 entertainment band with warm slot windows,
16.8–38.4 six residential floors of limestone spandrels and ribbon windows,
38.4–43.8 rooftop volumes. The parapets are rings, not lids, so the pool, lantern,
restaurant and terrace read from above.

**Known dimensional mismatch:** the interiors are planned at 1:1 on the 212 × 144 m
envelope, while the city plot allows a 112.2 × 23.4 m precinct. The three-wing parti,
the storey stack and the level programme match; the interior galleries are
longer and deeper than the exterior wings. Closing that gap needs either a larger
city parcel (a multi-block redevelopment, with the retained streets bridged) or a
re-planned interior at the city scale. Neither is done. This is decision gate G1 in the
[recovery plan](RECOVERY-PLAN.md); no visual polish starts before it is resolved.

## Residences

- 47 door slots per residential floor, four galleries: central 11, west 12, east 12, rear 12.
- 281 suites: 256 resident, 24 guest reserve, 1 housekeeping store (L7 slot 9).
- Numbers 301–347, 401–447 … 801–847; the original 301–311 … 801–811 are unchanged.
- Guest reserve is the Garden Gallery: 336–347 and 436–447, `MAX_GUEST_ROOMS = 24`.
- Each suite plan is 14 × 14 m: entry, living, kitchen, bathroom, bedroom, wardrobe.

## Circulation

| Core | Serves |
| --- | --- |
| `lift-atrium-north` | B1, L1, L2, L9 |
| `lift-atrium-south` | B1, L1, L2 |
| `lift-west` | B1–L8 |
| `lift-east` | B1–L8 |
| `lift-rear` | B1–L8 |
| `lift-service` | B1, L1, L2 |
| `stair-west`, `stair-east`, `stair-rear` | B1–L8 |
| `stair-atrium` | B1, L1, L2 |
| `esc-west`, `esc-east` | B1 ↔ L1 |

## Scenes

`lobby` = L1 (all seven plates, one continuous floor), `marketplace` = B1,
`casino` = L2, `hallway` = one whole residential floor, `rooftop` = the Roof (R). The old
`boutique`, `food_court`, `offices`, `resort-wing`, `restrooms` and
`entertainment-wing` locations remain valid map aliases that draw subsets of the same
floors; their doors open rooms rather than teleporting.

## Interior finish

`src/game/resort/meridianFinish.ts` dresses every plan room from its id and name
(`themeFor`): themed floor, lit fascia and bronze portal on the side that opens onto
circulation, stocked back wall, pendants or chandeliers that fade with the ceiling in
the aerial view, and set pieces for the gaming hall, high-limit salon, club, music
venue, arena, VIP salons, food hall, dock, library and winter garden. Concourses get a
travertine runner and hanging end signs. Each residential floor's annex and rear room
hold that floor's amenity (L3 winter garden, L4 library, L5 fitness, L6 sky terrace,
L7 kitchen, L8 club lounge). Suite types are distinguished by
`src/game/suiteStyles.ts`. The rooftop and the exterior have an evening lighting pass.

## Networked shells

Every independently enterable space is also its own networked location: 467 shells (50 B1, 53
L1, 29 L2, 55 per residential floor, 5 on the Roof), each with a unique id (`meridian.l4.suite-402`), a
configurable capacity, an access mode, its own scripts and exits, and an independent room design.
Shells are scenes inside the one `city:main` instance, not separate servers; presence, chat and
voice are fenced by the shell id. The master plan in this document still owns every rectangle,
plate, core and shared wall. `npm run check:meridian-shells` validates the plan, the registry and
the designs, and writes the complete registry to [meridian-shells.json](./meridian-shells.json).
See [MERIDIAN-SHELLS.md](./MERIDIAN-SHELLS.md).

## Spawn

A player who logs in is resolved to their suite or their designated guest room, the
matching residential floor is loaded and the character starts inside the room. The
lobby is a destination, never the spawn point.

## Validation

`validateArchitecture()` must return an empty problem list, and does: ten levels,
three podium plates on 0/1/2, stepped podium areas, 281 suites, four galleries with
47 entries, full-height west/east/rear stairs, a lift to both the basement and the
roof, two B1↔L1 escalators, a 36 × 20 m pool and the full rooftop programme.

`npm run plans:render` regenerates the drawings; `npm test` runs the acceptance
suite (typecheck separately with `npx tsc --noEmit`).


---

## Approved Floor 1 design — five open primary rooms

Floor 1 now has **five primary multiplayer rooms**: the central **Grand Atrium**, plus **Fashion Hall**, **Dining Hall**, **Entertainment Hall** and **Lifestyle Hall**. Each has its own shell identity. The four halls open directly onto the atrium through broad architectural openings, while remaining separate multiplayer rooms.

Each hall is a continuous open-floor environment, not a collection of enclosed corridors or boxed-in shop units. Individual destinations sit along the perimeter walls and are entered through distinctive wall-fronted entrances. Entrances may be open storefront portals, recessed glass entries, broad double doors, arches, illuminated portals, display-front openings or other destination-specific designs; a plain single door is not the default. A destination can load into its own room shell, and exiting returns the player to the hall at the same entrance.

Suggested destination families:
- **Fashion Hall:** clothing, shoes, accessories, beauty retail, salons and fitting destinations.
- **Dining Hall:** restaurants, cafés, food counters, food-court seating and individual dining venues.
- **Entertainment Hall:** arcade, games, activities, event venues and social attractions.
- **Lifestyle Hall:** home and living, convenience retail, specialty shops and services.

Keep sightlines, generous walkways and floor continuity open. Use lighting, signage, flooring, ceiling treatments and landmarks to distinguish areas without building unnecessary partitions. Shell boundaries are logical multiplayer boundaries; they do not require physical walls.

**Vertical circulation decision:** no staircases and no escalators anywhere in the final building. Elevators are the only vertical transportation. Former stair/escalator footprints are reclaimed for usable space. This is the approved design direction; the current geometry, shell registry and drawings still require implementation updates.
