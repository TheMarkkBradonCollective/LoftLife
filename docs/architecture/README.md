# LoftLife — Architectural Drawing Set

Original black-and-white architectural drawings for the **Niagara Loft Resort & Casino**,
generated directly from `shared/hotel-architecture.mjs` — the same data the in-game
building directory and the automated tests read. Every floor in this set is the floor
that exists in the game: the plate sizes, core positions, suite numbers and door slots
are the runtime values, not an illustration.

> Regenerate with `npm run plans:render` (or `node scripts/render-architecture-plans.mjs`).
> The building is the **LoftLife Meridian**, a composite city resort with non-rectangular public floors.

## Drawing index

| Drawing | Title | Content |
| --- | --- | --- |
| [A-00](A-00-overview.svg) | Building overview & section | Nine stacked levels to scale, core shafts, heights |
| [A-01](A-01.svg) | Level 1 — Arrival Hall & Public Amenities | Complete floor plan, 3120 m² plate |
| [A-02](A-02.svg) | Level 2 — Gaming Hall & Entertainment | Complete floor plan, 3080 m² plate |
| [A-03](A-03.svg) | Level 3 — Resident Suites 301 – 311 & Winter Garden | Complete floor plan, 529.44 m² plate |
| [A-04](A-04.svg) | Level 4 — Resident Suites 401 – 411 & Sky Lounge | Complete floor plan, 529.44 m² plate |
| [A-05](A-05.svg) | Level 5 — Resident Suites 501 – 511 & Atrium Void & Reading Gallery | Complete floor plan, 512.64 m² plate |
| [A-06](A-06.svg) | Level 6 — Resident Suites 601 – 611 & South Terrace | Complete floor plan, 517.44 m² plate |
| [A-07](A-07.svg) | Level 7 — Resident Suites 701 – 710 & Housekeeping | Complete floor plan, 391.68 m² plate |
| [A-08](A-08.svg) | Level 8 — Resident Suites 801 – 811 & Pool-View Lounge | Complete floor plan, 433.68 m² plate |
| [A-09](A-09.svg) | Level 9 — Sky Pool & Rooftop Resort | Complete floor plan, 1576 m² plate |
| [A-10](A-10-directory.svg) | Building directory | Level directory + all 65 suite numbers |

## Suite room plans

Every private suite has its own 1:50 plan in [rooms/](rooms/): **65 drawings**.

| Level | Suites | Plans |
| --- | --- | --- |
| 3 | 11 | [301](rooms/A-301.svg) · [302](rooms/A-302.svg) · [303](rooms/A-303.svg) · [304](rooms/A-304.svg) · [305](rooms/A-305.svg) · [306](rooms/A-306.svg) · [307](rooms/A-307.svg) · [308](rooms/A-308.svg) · [309](rooms/A-309.svg) · [310](rooms/A-310.svg) · [311](rooms/A-311.svg) |
| 4 | 11 | [401](rooms/A-401.svg) · [402](rooms/A-402.svg) · [403](rooms/A-403.svg) · [404](rooms/A-404.svg) · [405](rooms/A-405.svg) · [406](rooms/A-406.svg) · [407](rooms/A-407.svg) · [408](rooms/A-408.svg) · [409](rooms/A-409.svg) · [410](rooms/A-410.svg) · [411](rooms/A-411.svg) |
| 5 | 11 | [501](rooms/A-501.svg) · [502](rooms/A-502.svg) · [503](rooms/A-503.svg) · [504](rooms/A-504.svg) · [505](rooms/A-505.svg) · [506](rooms/A-506.svg) · [507](rooms/A-507.svg) · [508](rooms/A-508.svg) · [509](rooms/A-509.svg) · [510](rooms/A-510.svg) · [511](rooms/A-511.svg) |
| 6 | 11 | [601](rooms/A-601.svg) · [602](rooms/A-602.svg) · [603](rooms/A-603.svg) · [604](rooms/A-604.svg) · [605](rooms/A-605.svg) · [606](rooms/A-606.svg) · [607](rooms/A-607.svg) · [608](rooms/A-608.svg) · [609](rooms/A-609.svg) · [610](rooms/A-610.svg) · [611](rooms/A-611.svg) |
| 7 | 10 | [701](rooms/A-701.svg) · [702](rooms/A-702.svg) · [703](rooms/A-703.svg) · [704](rooms/A-704.svg) · [705](rooms/A-705.svg) · [706](rooms/A-706.svg) · [707](rooms/A-707.svg) · [708](rooms/A-708.svg) · [709](rooms/A-709.svg) · [710](rooms/A-710.svg) |
| 8 | 11 | [801](rooms/A-801.svg) · [802](rooms/A-802.svg) · [803](rooms/A-803.svg) · [804](rooms/A-804.svg) · [805](rooms/A-805.svg) · [806](rooms/A-806.svg) · [807](rooms/A-807.svg) · [808](rooms/A-808.svg) · [809](rooms/A-809.svg) · [810](rooms/A-810.svg) · [811](rooms/A-811.svg) |

## Building dimensions

| Item | Value |
| --- | --- |
| Levels | 9 |
| Overall height | 35.15 m (lobby 6.35 m + eight 3.6 m storeys) |
| Floor-to-floor | 3.6 m typical |
| Lobby clear height | 6.35 m (double-height atrium) |
| Level 1 composite | 90.4 × 64.2 m (48 × 32 m lobby + resort, food-court, boutique and office wings) |
| Level 2 composite | 44.0 × 59.1 m (44 × 30 m casino + 44 × 30 m entertainment wing) |
| Levels 3–8 plate | 28.8 × 10.8 m suite gallery |
| Level 9 plate | 44.0 × 30.0 m open-air roof deck |
| Suite module | 14.0 × 14.0 m (196 m²) |
| Suite clear height | 3.42 m |
| Suites | 65 private suites, all resident-ownable; guest stays borrow any unowned suite |
| Guest stays | 11 concurrent (policy limit, not a suite shortage) |
| Residential corridor | 28.8 × 8.4 m, 11 door slots |
| Main elevator bank | x 0–15, z −14.2, serves levels 1–9 |
| Suite gallery lift | x −12, z 0, serves levels 3–9 |
| North emergency stair | x −21.2, z −14.2, serves levels 1–9 |
| South emergency stair | x 20.5, z 14.2, serves levels 1–9 |
| Gallery east stair | x 13.6, z 2.6, serves levels 3–9 |

## Room numbering

Room numbers are the level digit followed by the two-digit suite slot: **301** is
level 3, slot 1; **811** is level 8, slot 11. Level 7 ends at 710 because its east-end
door is the housekeeping and linen room. Suite 402 is the signature suite and the
first suite allocated to a new account.

## The suite-gallery model

Levels 3–8 are drawn as what the game actually implements: a double-loaded suite
gallery with eleven numbered doors, a dedicated lift, an emergency stair and the
housekeeping/linen room. Each numbered door opens into an independent **14.0 × 14.0 m**
private suite with its own bathroom, built-in wardrobe, sleeping and living zones and a
full-height south window wall. Because a suite is its own 196 m² volume rather than a
slice of a narrow slab, it is documented on its own 1:50 plan (one per suite) instead of
being squeezed into the gallery drawing. The gallery plan shows the circulation, the core
and every suite entry; the suite plan shows the room you enter. Together they are the
complete, buildable description of the level.

## Drawing conventions

- Pure black and white on white; grey tints only separate programme (amenity, service, outdoor, core).
- Structural walls are poché: heavy black envelope, 1.8–2.0 mm partitions.
- Doors are drawn open at 90° with a dashed swing arc; the gap is the clear opening.
- Windows are double lines with mullions; stairs show treads and an UP arrow; lifts show the standard cross.
- All dimensions in metres. Do not scale from the drawing.
- Sheet size A3, level plans 1:250, suite plans 1:50.

## Level 1 and 2 amenity wings

The wings are part of the drawing bounds and the 3D building, not annotation boxes:
Level 1 carries the 44 × 34 m resort wing (fitness, spa, salon, community room, men’s and
women’s lockers, laundry, restrooms, housekeeping, staff and management offices, maintenance,
storage, break room, AV store), the 28 × 22 m food court, the 21 × 15 m boutique and the
22 × 16 m office block. Level 2 carries the 44 × 30 m entertainment wing (arcade, 40-seat
theatre, sports bar, sky lounge, dance floor, three VIP rooms, two karaoke rooms, restrooms,
coat check and promenade). Wing rooms and doors come from the same `shared/wings.mjs` data
the 3D builders use.

_Generated 2026-12-07 from the shared building data._
