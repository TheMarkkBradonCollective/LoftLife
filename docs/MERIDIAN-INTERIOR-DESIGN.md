# Meridian interior design & furnishing

_Last updated: 9 December 2026 · branch `freebuff/22a27dc9a2276e3c90b409fb`_

This record covers the interior design of every location in the LoftLife Meridian, using the
assets the repository already owns. It states what was audited, how each category is designed,
what changed, what is missing, and exactly what was and was not verified.

---

## 1. What was audited

| Area | Module | Finding |
| --- | --- | --- |
| Master plan | `shared/resort-architecture.mjs` | Ten levels. 54 circulation spaces, 89 amenities, 45 service rooms, 11 outdoor spaces, 281 suites, 6 cores. |
| Shell registry | `shared/meridian-shells.mjs` | 471 independently enterable shells; 281 are suites. `meridian.<level>.<space>` ids. |
| Room design layer | `shared/meridian-room-design.mjs` | Per-shell finishes, lighting, furniture list, features and placements. Only 4 shells have an override; placements are empty for every shell. |
| Furniture catalogue | `shared/meridian-furniture-catalogue.mjs` | 43 placeable pieces in 12 kinds. Every piece is drawn by `shellPlacementMesh()` with its own blocker, and each new piece names the authored catalog item it stands for. |
| Finish kit | `src/game/resort/meridianFinish.ts` | 28 themes, floor/wall/ceiling finishes, shopfronts, stocked walls, and the set pieces: club, DJ, music hall, arena, VIP salons, gaming, food hall, kitchen, loading dock, library, garden. |
| Plan furnisher | `src/game/resort/resortBuilding.ts` | Generic lounge, dining, bar, shop, casino, slots, arcade, theatre, bowling, gym, spa and office layouts, plus the rooftop set pieces (pool, cabanas, decks, loungers, lounges, garden, event deck). |
| Lighting | `src/game/interiorLighting.ts`, `shared/light-fixtures.mjs`, `shared/window-light.mjs` | Desk lamps, pendants, chandeliers, emissive fixtures and daylight at openings, all budgeted per graphics tier. |
| Presentation | `src/game/interiorOcclusion.ts`, `wallCutaway.ts`, `src/game/resort/shellGeometry.ts` | Ceilings and hung pieces live in the `upper` group (faded for the aerial camera); walls live in per-side groups (cut away per side); each shell is its own geometry unit. |

### Gaps the audit found

1. **Back of house was empty.** All 45 service rooms were walled and floored and then left bare:
   stockrooms, linen, restrooms, lockers, plant, staff rooms, porters, the information and guest
   services desks. The plan furnisher returned early for `kind === 'service'`.
2. **Event rooms were furnished as lounges.** The L1 Assembly & Event Hall and the L2 Event Space
   resolved to the lounge fallback — sofas in an event hall.
3. **The lounge fallback could push furniture through a wall.** A 10 × 5 m room placed a coffee
   table 1.3 m in front of a sofa, outside the room.
4. **A room's plan category was ignored.** "Game Lounge" became a sofa lounge; "Wellness & Sauna"
   became a lounge. Only the room name was matched, and only for some names.
5. **Kitchens had a counter and nothing else** — no cooking line detail, no shelf, no interaction.
6. **The roof's enclosed service rooms** (changing rooms, restrooms, plant, store) had a floor and a
   shopfront only.

---

## 2. Design by location category

The design is selected from the plan, not invented per room: the theme reads the space id, name and
kind, then the fit-out places real geometry, blockers, sittable seats and one interaction anchor
per functional point. Sizes and offsets follow the room rectangle, so a 2 × 2 m cupboard and a
60 × 20 m hall both get a valid layout.

| Theme | Locations | Design |
| --- | --- | --- |
| fashion, beauty, market, home (37 retail shells) | Atelier Row, Denim House, Footwear Hall, salons, fragrance, showrooms, convenience, dwellings retail | Shopfront with the room's name, lit display windows, stocked back wall, till counter, central display table, browsing space. |
| dining, bar, foodhall (23 dining + bar shells) | Grand Restaurant, Atrium Café, Food Hall, lobby bar, pool bar, club lounge | Counters, bar back, stools, dining tables and chairs on a real pitch, service anchors that serve meals and drinks. Food hall gets five named stalls and communal benches. |
| casino, highlimit, vip, gaming (6 shells) | Gaming Hall, High-Limit Salon, VIP Lounge, two private salons, players club | Felt tables with stools and per-table prompts, slot banks, velvet ropes, chandeliers, salon sofas and a bar cabinet. |
| club, dj, music, arena, arcade (5 shells) | Nightclub, DJ Stage, Live Music Venue, Competition Arena, Arcade Hall, Game Lounge | Dance floor with LED texture, DJ booth and decks, truss lighting, stage, amps, tiered seating, cabinets on a 2.0 × 2.4 m pitch. |
| event (2 shells) | Assembly & Event Hall, Event Space | **New.** Lit stage with lectern and screen, banquet rounds with six chairs each, credenza with water, stage lamps, event prompt. |
| office (7 shells) | Management Offices, Building Operations, Security, Cashier & Cage, Cage Office, Gaming Operations, Entertainment Offices | **New.** Desk pods with monitors and chairs, meeting table with four chairs and a whiteboard (rooms 9 m deep or more), credenza. |
| frontdesk (information, guest services, check-in desks) | Directory & Guest Services, Guest Services Desk | **New.** Stone-topped counter, records shelf behind it, terminal, bell, card reader, staff stools, fascia sign, prompt. |
| store (11 shells) | Stockrooms, larder, building storage, housekeeping & linen, marketplace storage | **New.** Shelving runs on both side walls, crate island, packing trolley where the room has width, stock prompt. |
| restroom (10 shells) | Lobby, retail, rear, gaming, arcade, rooftop and marketplace restrooms; spa and roof changing rooms | **New.** Stalls with partitions and doors, vanity with basins and lit mirrors, hand-dryer, clear walking apron. |
| service (13 shells) | Plant and maintenance, porters, staff facilities, break rooms, service cupboards | **New.** Plant rooms get boilers, a pipe run, a hazard line and a workbench. Porters get luggage racks and a side-wall desk. Staff rooms get lockers, dining table, chairs, noticeboard and vending. Cupboards under 3.6 m get one lit vending unit. |
| kitchen (3 shells) | Hot Kitchen, Cold Kitchen & Bakery, Food Hall Kitchen | Cooking line, hob, hood, pass rail, prep island, pan shelf, pass prompt. |
| wellness, spa, gym (5 shells) | Spa Treatment Rooms, Spa Relaxation Lounge, Residents Fitness Studio, Wellness & Sauna, Beauty Treatment Rooms | Treatment beds, loungers, gym rigs, steam and sauna volumes, calm anchors. |
| library, lounge, garden, outdoor (34 shells) | Reading Library, Study Rooms, Winter Garden, terrace decks, Sky Terrace, galleries | Stocked book walls, reading tables and chairs, carpet lounge rows with a coffee table in front of each sofa, olive trees and fire pits. |
| pool (rooftop) | Sky Pool, four cabanas, changing rooms | Pool basin, coping, steps, loungers, cabana canopies with daybeds, festoon lighting. |
| circulation (54 shells) | Promenades, galleries, arrival halls, lift lobbies | Travertine runner with bronze edging, pendants on the centre line, hanging name signs, benches and planters. |

The three open lobby desks (Reception, Concierge, Lobby Lounge) are drawn as open desks in the
atrium by `src/game/resort/meridianAtrium.ts`, not as walled rooms.

---

## 3. What changed in this pass

Second pass (furniture catalogue and venue audit):

- `shared/meridian-furniture-catalogue.mjs` — all 19 furniture ids the room designs named but the
  catalogue lacked now have an entry: size, height, mesh kind, colour, and a `source` naming the
  authored catalog item whose form they follow. The `decor` kind was added for small props that the
  renderer draws as a solid proxy box (till, tray, rail, cart). The catalogue went from 24 to 43
  pieces and from 11 to 12 kinds.
- `shared/meridian-room-design.mjs` — `validateShellDesigns()` now fails when a design names a piece
  that is not in the catalogue, so this cannot drift again.
- Re-run of `check:meridian-shells`: 471 shells, 0 problems, 43 catalogue pieces, 0 missing ids.

First pass (furnishing):

- `src/game/resort/meridianFinish.ts` — five new fit-outs (`furnishEvent`, `furnishRestroom`,
  `furnishStore`, `furnishOfficeRoom`, `furnishService`) plus a true `furnishFrontDesk`, and the
  new `frontdesk` theme. Kitchens gained a line, hood, pass, island, shelf and prompt.
- `src/game/resort/resortBuilding.ts` — the rooftop now finishes its back-of-house and desk rooms
  with the same kit, seats and anchors converted to the rooftop record. The lounge layout is
  size-aware (no furniture through a wall), the room's plan category now selects the arcade and
  event designs, wellness and sauna rooms get the spa design, and the shop branch matches studios.
- `scripts/check-interior-design.mjs` — new headless interior design gate, run as
  `npm run check:interiors`.
- `package.json` — the `check:interiors` script.

Nothing in the shell registry, the master plan, the door domain, the multiplayer protocol or the
suite system changed.

---

## 4. Verification

`npm run check:interiors` builds every planned room's fit-out with the same kit the renderer uses
and checks it as a space a player must walk through:

```
Meridian interior design gate
  arena 2 · beauty 11 · casino 1 · club 1 · dining 7 · event 2 · fashion 18 · garden 6 ·
  home 4 · kitchen 3 · library 2 · lounge 15 · market 6 · music 1 · office 7 · restroom 10 ·
  service 13 · spa 5 · store 11 · vip 4 · …            142 rooms
OK: every furnished room is non-empty, keeps its doorway clear and stays walkable.
```

Each room is checked for: real geometry (not an empty shell), no piece outside its own rectangle,
a clear doorway strip, and at least 35 % of the floor reachable from the door with the game's own
walking radius and blocker rule. The rooftop pool, decks, cabanas and lounges are excluded because
the rooftop set-piece builder places them; its service rooms are included.

Also passing: `npx tsc --noEmit`; `npm run check:meridian-shells` (471 shells, plan, registry and
design records agree); `node --test server/test/meridian-*.test.mjs server/test/world-build.test.mjs`
(51 tests).

Not verified: **rendered screenshots and a visual ISO/third-person pass.** The capture page loads in
the cloud browser but `Page.captureScreenshot` times out because the WebGL scene never yields a
frame there, and this VM has no root access to install the browser libraries that the repository's
`scripts/capture-interior-playwright.mjs` needs. The placement, collision and walkability of every
room are machine-checked; the look of the new rooms is not.

---

## 5. Furniture catalogue: all 19 names resolved

Every furniture id named by a room design now has a catalogue entry. Dimensions are metres, `w`
east–west, `d` north–south, `h` up. `source` is the authored catalog item the proxy follows.

| Design id | Kind | Size (w × d × h) | Existing asset it follows |
| --- | --- | --- | --- |
| `banquet_table` | table | 1.8 × 1.8 × 0.76 | `banquet_table` (Banquet Round Table, events/banquet) |
| `stacking_chair` | seat | 0.48 × 0.52 × 0.88 | `folding_chair` (Folding Event Chair) |
| `banquette` | seat | 2.0 × 0.9 × 1.15 | `restaurant_booth` (Restaurant Booth) |
| `high_table` | table | 0.8 × 0.8 × 1.05 | `high_top_table` (High-Top Cocktail Table) |
| `player_chair` | seat | 0.62 × 0.64 × 0.86 | `club_lounge_chair` (Club Lounge Chair) |
| `chip_tray` | decor | 0.42 × 0.32 × 0.09 | none; a tray on a felt table |
| `locker` | storage | 0.5 × 0.5 × 1.9 | none; metal locker form |
| `treatment_bed` | bed | 0.9 × 2.0 × 0.68 | `medical_bed` (Examination Bed) |
| `towel_stand` | storage | 0.5 × 0.4 × 1.15 | `world_towel_rail` (Towel Rail) |
| `bookshelf` | storage | 1.2 × 0.35 × 1.9 | `library_shelving` (Library Shelving) |
| `king_bed` | bed | 1.9 × 2.1 × 0.6 | `essentials_bed_oak` (Oak Platform Bed) |
| `desk` | table | 1.4 × 0.7 × 0.75 | `essentials_desk` (White Panel-Leg Desk) |
| `reception_sofa` | seat | 1.9 × 0.85 × 0.85 | `waiting_sofa` (Waiting Area Sofa) |
| `luggage_cart` | decor | 1.0 × 0.62 × 1.0 | `luggage_cart` (Hotel Luggage Cart) |
| `runner_bench` | seat | 1.4 × 0.45 × 0.48 | `essentials_bench` (Upholstered Bed Bench) |
| `wayfinding_sign` | screen | 0.9 × 0.16 × 2.1 | none; floor directory totem |
| `rail` | decor | 1.2 × 0.5 × 1.5 | none; clothing rail |
| `mirror` | screen | 1.0 × 0.12 × 1.8 | `mirror_full_length` (Full-Length Mirror) |
| `till` | decor | 0.45 × 0.4 × 0.32 | none; counter terminal |

No second furniture system was created: these are entries in the existing room-design catalogue,
and the existing `shellPlacementMesh()` draws every kind. `decor` is the only new kind, and it uses
the renderer's existing solid-box branch.

`validateShellDesigns()` now rejects a design that names a piece outside this catalogue. The shell
gate reports 43 pieces and 0 missing ids.

## 6. Venue audit: chapel, cinema, theatre, bowling, karaoke, convention centre, boardrooms

Searched the master plan, the shell registry, the city venue list, the venue and resort builders,
the catalog and the docs. Result: one venue exists in full (cinema), three have partial support with
no room, and three do not exist.

| Venue | Status | Evidence |
| --- | --- | --- |
| **Cinema** | **Exists — city, not Meridian.** A walk-up LoftLife Cinema with a facade, an interior, a box office, seat rows and a screen, a ticket item, a taxi stop, a map landmark and a capture shot. | `src/game/venues.ts` (`cinema`, “LoftLife Cinema”), `src/game/venueBuilder.ts` `buildCinemaInterior()`, `shared/finance.mjs` `cinema_ticket`, `shared/taxi-destinations.mjs`, `shared/city-landmarks.mjs`. No cinema shell exists in the Meridian plan. |
| **Theatre** | **Partial — engine support, no room.** A raked-seat and stage furnisher exists but matches only room names containing “theatre”, and no Meridian or city space is named that, so it never runs. The city's Event Hall has a real stage and seating and serves the live-performance role. | `src/game/resort/resortBuilding.ts` `furnishTheatre()` and its name match; `src/game/venueBuilder.ts` `buildEventHallInterior()`; `shared/building-map.mjs` search aliases and a stale plate comment still say “theatre”. |
| **Bowling** | **Partial — orphan code, no room.** A lane-and-pin furnisher exists and is wired by name, but there is no bowling space in the plan, no city venue and no catalog asset. Unreachable today. | `src/game/resort/resortBuilding.ts` `furnishBowling()`; no match in `shared/resort-architecture.mjs` or `shared/catalog/expansion.mjs`. |
| **Karaoke** | **Not implemented.** One tag in the creator asset library, no room, no machine asset. | `shared/creator/library.mjs` (asset-matching tag only). |
| **Chapel** | **Not implemented.** No space, no code, no asset. | No match in `shared/`, `src/` or the 476-item catalog. |
| **Convention centre** | **Partial — function covered, no centre.** The Assembly & Event Hall (L1, 18 × 8 m), Event Space (L2, 10 × 56 m) and Event Deck (L9, 36 × 22 m) are furnished for banquet and assembly use; the city Event Hall adds another. There is no dedicated convention centre with breakout rooms. | `shared/resort-architecture.mjs` spaces; §2 event design; `src/game/venueBuilder.ts` `buildEventHallInterior()`. |
| **Boardrooms** | **Asset exists, no room.** Conference tables, monitors and desks are in the catalog. Management Offices and Building Operations carry a meeting table only when the room is 9 m deep or more; no shell is a boardroom. | `shared/catalog/expansion.mjs` `conference_table`, `desk_monitor`, `essentials_desk`; `furnishOfficeRoom()` in `meridianFinish.ts`. |
| **Esports** | Covered by the Competition Arena. No separate esports shell. | `meridian.l2.competition-arena`, `furnishArena()`. |

### What each one needs

| Venue | Needs |
| --- | --- |
| Cinema | Nothing for the Meridian. It already exists in the city as a complete venue. A Meridian cinema would duplicate it. |
| Theatre | A master-plan space named or themed as a theatre, or a rename of an existing venue. The furnisher is ready. |
| Bowling | A master-plan space and at least one lane asset. The furnisher is a simple proxy today. |
| Karaoke | A master-plan space, a karaoke machine asset and a room fit-out. Nothing exists. |
| Chapel | A master-plan space and assets (pews, altar, lighting). Nothing exists. |
| Convention centre | A master-plan space with breakout rooms and a partition/foldable-wall asset. The event halls cover the basic function. |
| Boardrooms | A master-plan space. The furniture assets exist. |

A new venue is a master-plan change: it adds a space rectangle, a shell id, a capacity, an access
rule, a map entry and plan drawings. That was not done in this pass, because the request was to
audit and report these venues, and because the master plan is the authority for the building.

## 7. Completion status

| Work | Status |
| --- | --- |
| Furnish every planned room with the existing assets | **Done** — 142 plan rooms; machine-checked. |
| Reconcile the furniture catalogue with the room designs | **Done** — 19 of 19 added, gate enforced. |
| Audit the seven missing venues | **Done** — §6. |
| Build the missing venues | **Not done** — they need master-plan spaces; not requested in this pass. |
| Visual check of the new rooms in ISO and third person | **Not done** — see §4. |

The 281 suites are furnished by the player suite system, not by environment design, and are out of
scope.
