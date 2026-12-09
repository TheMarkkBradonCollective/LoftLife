# The Meridian — Architectural Drawing Set

Original black-and-white architectural drawings for the **LoftLife Meridian**,
generated directly from `shared/resort-architecture.mjs` and `shared/hotel-layout.mjs` —
the same data the in-game building, directory, map and automated tests read. Every
floor in this set is the floor that exists in the game: plate sizes, core positions,
suite numbers and door slots are runtime values, not an illustration.

> Regenerate with `npm run plans:render` (or `node scripts/render-architecture-plans.mjs`).

<<<<<<< HEAD
**LoftLife Meridian** · City Resort, Marketplace & Residences · 11 levels · 305 suites · 52.4 m · 212 × 144 m envelope.
=======
**LoftLife Meridian** · City Resort, Marketplace & Residences · 10 levels · 281 suites · 53.6 m · 212 × 144 m envelope.
>>>>>>> origin/freebuff/3cbab2a35250f78b8f65d36a

## Drawing index

| Drawing | Title | Content |
| --- | --- | --- |
| [A-10](A-10-overview.svg) | Building overview & section | Eleven stacked levels to scale, core shafts, heights, building data |
| [A-00](A-00.svg) | B1 — The Marketplace | Complete floor plan, 18632 m², 9 plate(s) |
| [A-01](A-01.svg) | L1 — Grand Lobby, Retail & Dining | Complete floor plan, 17360 m², 7 plate(s) |
<<<<<<< HEAD
| [A-02](A-02.svg) | L2 — Casino & Entertainment | Complete floor plan, 14080 m², 4 plate(s) |
| [A-03](A-03.svg) | L3 — Resident Suites 301 – 347 & Winter Garden | Complete floor plan, 15376 m², 1 plate(s) |
| [A-04](A-04.svg) | L4 — Resident Suites 401 – 447 & Reading Library | Complete floor plan, 15376 m², 1 plate(s) |
| [A-05](A-05.svg) | L5 — Resident Suites 501 – 547 & Residents Fitness | Complete floor plan, 15376 m², 1 plate(s) |
| [A-06](A-06.svg) | L6 — Resident Suites 601 – 647 & Sky Terrace | Complete floor plan, 15376 m², 1 plate(s) |
| [A-07](A-07.svg) | L7 — Resident Suites 701 – 747 & Residents Kitchen | Complete floor plan, 15376 m², 1 plate(s) |
| [A-08](A-08.svg) | L8 — Resident Suites 801 – 847 & Club Lounge | Complete floor plan, 15376 m², 1 plate(s) |
| [A-09](A-09.svg) | L9 — Sky Residences · Penthouses 901 – 924 & Sky Lounge | Complete floor plan, 15376 m², 1 plate(s) |
| [A-10](A-10.svg) | Roof — Roof Resort | Complete floor plan, 10496 m², 4 plate(s) |
| [A-11](A-11-directory.svg) | Building directory | Level directory, circulation schedule and all 305 suite numbers |
=======
| [A-02](A-02.svg) | L2 — Entertainment: Theatre, Nightclub, Casino & Cannabis Lounge | Complete floor plan, 12960 m², 5 plate(s) |
| [A-03](A-03.svg) | L3 — Resident Suites 301 – 347 & Winter Garden | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-04](A-04.svg) | L4 — Resident Suites 401 – 447 & Residents Library | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-05](A-05.svg) | L5 — Resident Suites 501 – 547 & Residents Fitness | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-06](A-06.svg) | L6 — Resident Suites 601 – 647 & Sky Terrace | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-07](A-07.svg) | L7 — Resident Suites 701 – 747 & Housekeeping | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-08](A-08.svg) | L8 — Resident Suites 801 – 847 & Club Lounge | Complete floor plan, 2475.6 m², 4 plate(s) |
| [A-09](A-09.svg) | L9 — Rooftop Resort | Complete floor plan, 10496 m², 4 plate(s) |
| [A-11](A-11-directory.svg) | Building directory | Level directory, circulation schedule and all 281 suite numbers |
>>>>>>> origin/freebuff/3cbab2a35250f78b8f65d36a

## Suite room plans

Every private suite has its own 1:50 plan in [rooms/](rooms/): **305 drawings**.

| Level | Suites | Range | Plans |
| --- | --- | --- | --- |
| 3 | 47 | 301 – 347 | 47 plans in rooms/ |
| 4 | 47 | 401 – 447 | 47 plans in rooms/ |
| 5 | 47 | 501 – 547 | 47 plans in rooms/ |
| 6 | 47 | 601 – 647 | 47 plans in rooms/ |
| 7 | 46 | 701 – 747 | 46 plans in rooms/ |
| 8 | 47 | 801 – 847 | 47 plans in rooms/ |
| 9 | 24 | 901 – 924 | 24 plans in rooms/ |

## Dimensions

| Item | Value |
| --- | --- |
<<<<<<< HEAD
| Levels | 11 (B1 + L1 + L2 + 7 residential + rooftop) |
| Overall height | 52.4 m |
=======
| Levels | 10 (B1 + L1 + L2 + 6 residential + rooftop) |
| Overall height | 53.6 m |
>>>>>>> origin/freebuff/3cbab2a35250f78b8f65d36a
| Typical floor-to-floor | 4.05 m |
| Building envelope | 212 × 144 m |
| Suite module | 14.0 × 14.0 m (196 m²) |
| Residential gallery width | 8.4 m |
| Suites | 305 private suites, all resident-ownable |
| Guest rooms | 24 designated, allocated before resident rooms |
| Lift banks | 8 |
| Stairs | 4 |
| Escalators | 2 (B1 ↔ L1) |
| Structure | 9 m grid, 0.6 m composite columns |

### Level areas and heights

| Level | Name | Use | Plates | Area m² | Clear height m |
| --- | --- | --- | --- | --- | --- |
| B1 | The Marketplace | retail | 9 | 18632 | 5 |
| L1 | Grand Lobby, Retail & Dining | public | 7 | 17360 | 9.6 |
<<<<<<< HEAD
| L2 | Casino & Entertainment | entertainment | 4 | 14080 | 7.2 |
| L3 | Resident Suites 301 – 347 & Winter Garden | residential | 1 | 15376 | 3.6 |
| L4 | Resident Suites 401 – 447 & Reading Library | residential | 1 | 15376 | 3.6 |
| L5 | Resident Suites 501 – 547 & Residents Fitness | residential | 1 | 15376 | 3.6 |
| L6 | Resident Suites 601 – 647 & Sky Terrace | residential | 1 | 15376 | 3.6 |
| L7 | Resident Suites 701 – 747 & Residents Kitchen | residential | 1 | 15376 | 3.6 |
| L8 | Resident Suites 801 – 847 & Club Lounge | residential | 1 | 15376 | 3.6 |
| L9 | Sky Residences · Penthouses 901 – 924 & Sky Lounge | residential | 1 | 15376 | 3.6 |
| Roof | Roof Resort | recreation | 4 | 10496 | 5.4 |
=======
| L2 | Entertainment: Theatre, Nightclub, Casino & Cannabis Lounge | entertainment | 5 | 12960 | 12 |
| L3 | Resident Suites 301 – 347 & Winter Garden | residential | 4 | 2475.6 | 3.6 |
| L4 | Resident Suites 401 – 447 & Residents Library | residential | 4 | 2475.6 | 3.6 |
| L5 | Resident Suites 501 – 547 & Residents Fitness | residential | 4 | 2475.6 | 3.6 |
| L6 | Resident Suites 601 – 647 & Sky Terrace | residential | 4 | 2475.6 | 3.6 |
| L7 | Resident Suites 701 – 747 & Housekeeping | residential | 4 | 2475.6 | 3.6 |
| L8 | Resident Suites 801 – 847 & Club Lounge | residential | 4 | 2475.6 | 3.6 |
| L9 | Rooftop Resort | recreation | 4 | 10496 | 5.4 |
>>>>>>> origin/freebuff/3cbab2a35250f78b8f65d36a

## Vertical circulation

| Core | Kind | Serves |
| --- | --- | --- |
| Atrium North Lift Bank | elevator | B1, L1, L2 |
| Atrium South Lift Bank | elevator | B1, L1, L2 |
<<<<<<< HEAD
| Fashion Wing Lift Bank | elevator | B1, L1, L2 |
| Dining Wing Lift Bank | elevator | B1, L1, L2 |
| Garden Wing Lift Bank | elevator | B1, L1, L2 |
| Service Lift | elevator | B1, L1, L2 |
| Residential Lift Bank A | elevator | B1, L1, L2, L3, L4, L5, L6, L7, L8, L9, L10 |
| Residential Lift Bank B | elevator | L2, L3, L4, L5, L6, L7, L8, L9 |
| Fashion Wing Stair | stair | B1, L1, L2 |
| Dining Wing Stair | stair | B1, L1, L2 |
| Garden Wing Stair | stair | B1, L1, L2 |
| Grand Atrium Stair | stair | B1, L1, L2 |
=======
| Fashion Wing Lift Bank | elevator | B1, L1, L3, L4, L5, L6, L7, L8 |
| Dining Wing Lift Bank | elevator | B1, L1, L3, L4, L5, L6, L7, L8 |
| Garden Wing Lift Bank | elevator | B1, L1, L3, L4, L5, L6, L7, L8, L9 |
| Service Lift | elevator | B1, L1 |
| Fashion Wing Stair | stair | B1, L1, L3, L4, L5, L6, L7, L8, L9 |
| Dining Wing Stair | stair | B1, L1, L3, L4, L5, L6, L7, L8, L9 |
| Garden Wing Stair | stair | B1, L1, L3, L4, L5, L6, L7, L8, L9 |
| Grand Atrium Stair | stair | B1, L1 |
>>>>>>> origin/freebuff/3cbab2a35250f78b8f65d36a
| Fashion Row Escalator | escalator | B1 ↔ L1 at x -22, z 14 |
| Beauty Row Escalator | escalator | B1 ↔ L1 at x 18, z 14 |

## Room numbering

A room number is the level digit followed by the two-digit door slot: **301** is
Level 3, slot 01; **847** is Level 8, slot 47. Slots 01–11 open onto the central
atrium gallery, 12–23 the west (Fashion) gallery, 24–35 the east (Dining) gallery
and 36–47 the rear (Garden) gallery. Level 7 carries 46 suites because slot 10 is
the housekeeping and linen room. The 24 guest rooms (336–347 and
436–447) are borrowed by guest stays before any resident suite is touched.

## The four-gallery model

Levels 3–8 are drawn as the game implements them: a 176 m spine gallery with the
central atrium suites, a west and an east wing of twelve suites each, and a rear
garden gallery of twelve suites reached through the annex. Each numbered door opens
into an independent 14.0 × 14.0 m private suite, documented on its own 1:50 plan.
The level plan shows circulation, cores and every suite entry; the room plan shows
the suite you enter.

## Drawing conventions

- Pure black and white on white; grey tints only separate programme (amenity, service, outdoor, core).
- Structural walls are poché: heavy black envelope, 1.8–2.0 mm partitions.
- Doors are drawn open at 90° with a dashed swing arc; the gap is the clear opening.
- Windows are double lines with mullions; stairs show treads and an UP arrow; lifts show the standard cross.
- Escalators are drawn as treaded flights with their travel direction.
- All dimensions in metres. Do not scale from the drawing.
- Sheet size A3, level plans 1:250, suite plans 1:50.

_Generated 2026-12-09 from the shared building data._
