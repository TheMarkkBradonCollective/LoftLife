# LoftLife Meridian — ten-level city resort

The **LoftLife Meridian** is the canonical building for this project: one connected
ten-level resort, marketplace and residential building on a 212 × 144 m envelope.
It replaces the previous nine-level, 65-suite casino hotel, whose single 24 m gallery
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
| L9 (`9`) | Pool deck, cabanas, sky lounge, rooftop dining, event deck, garden | 4 | 10,496 m² | 5.4 m |

Building height 48.8 m, floor-to-floor 4.05 m, 9 m column grid.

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
| `lift-rear` | B1–L9 |
| `lift-service` | B1, L1, L2 |
| `stair-west`, `stair-east`, `stair-rear` | B1–L9 |
| `stair-atrium` | B1, L1, L2 |
| `esc-west`, `esc-east` | B1 ↔ L1 |

## Scenes

`lobby` = L1 (all seven plates, one continuous floor), `marketplace` = B1,
`casino` = L2, `hallway` = one whole residential floor, `rooftop` = L9. The old
`boutique`, `food_court`, `offices`, `resort-wing`, `restrooms` and
`entertainment-wing` locations remain valid map aliases that draw subsets of the same
floors; their doors open rooms rather than teleporting.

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
