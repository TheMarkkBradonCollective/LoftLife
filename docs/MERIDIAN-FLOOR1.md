# LoftLife Meridian — Floor 1

Floor 1 is the approved plus-shaped public floor: the **Grand Central Atrium** at
the crossing and four equal wings — **Fashion**, **Dining**, **Entertainment**
and **Lifestyle**. It is implemented from one canonical plan module,
`shared/meridian-floor1.mjs`, which the architecture, the 3D geometry, the shell
registry, the building map, the directory and the tests all read.

Status: implemented on a feature branch, validated by the gates listed below.
Not merged, not deployed.

## 1. Footprint

| Item | Value |
| --- | --- |
| Bounding box | 124 m × 124 m (`FLOOR1_BOUNDS`) |
| Plates | 5 — the atrium and the four wings |
| Grand Atrium | 36 m × 36 m at the crossing |
| Each wing | 44 m long × 36 m wide |
| Wing circulation band | 18 m clear between the two destination rows |
| Floor height | 9.6 m floor-to-floor, 4.4 m room walls with open clerestory |

Plate edges overlap by 1 m at each seam so a body can walk from the atrium into
a wing without a gap. The four corners of the 124 m square stay open — they are
the covered space below the square upper floors.

## 2. Grand Central Atrium

The atrium is an independent destination, not a lobby corridor. It contains:

- the **Front Desk & Reception**, back-to-back with Lift Bank A;
- the **Concierge Desk** and **Guest Services & Information**;
- the **Atrium Social Lounge**, an open seating island in the centre;
- the **Atrium Bar & Coffee** and the **Atrium Stage & Events**;
- public restrooms and the covered arrival porch at the south tip;
- four broad wing portals, a bronze floor medallion, olive trees and a directory
  totem that names all four wings;
- the two lift portals, labelled with their service range.

All atrium desks and lounges are `open: true` in the plan, so they are furnished
without walls and the floor stays continuous.

## 3. The four wings

| Wing | Direction | Theme | Central lounge | Destinations |
| --- | --- | --- | --- | --- |
| Fashion Wing | west | warm ivory, walnut and bronze | Fashion Wing Lounge | 6 |
| Dining Wing | east | terracotta, oak and amber light | Dining Wing Lounge | 6 |
| Entertainment Wing | north | charcoal, neon magenta and brass | Entertainment Wing Lounge | 6 |
| Lifestyle Wing | south | sage, pale oak and daylight | Lifestyle Wing Lounge | 6 |

Each wing has three destinations on the north side, three on the south side and
the lounge in the middle, with five metres of clear circulation on both sides of
the lounge. Destinations open onto the central band through designed
wall-integrated entrances, not plain doors:

| Style | Treatment |
| --- | --- |
| `illuminated-portal` | Illuminated bronze portal |
| `display-front` | Display-front window opening |
| `glazed-frontage` | Full-height glazed frontage |
| `arch` | Stone archway |
| `double-doors` | Broad double doors |
| `storefront` | Open storefront counter |
| `broad-opening` | Broad open frontage |

## 4. Destination inventory

Every room below is one shell in the existing registry. Size is the plan
rectangle. Entrance is the wall treatment; activity is what a player can do
there.

| Wing | Name | Shell id | Size | Entrance | Activity |
| --- | --- | --- | --- | --- | --- |
| Atrium | Front Desk & Reception | reception | 14.4 × 3.2 m | open frontage | Check-in, keycards and guest stays |
| Atrium | Concierge Desk | concierge | 8 × 3.2 m | open frontage | Journeys, dining bookings and the City |
| Atrium | Guest Services & Information | guest-services | 8 × 3.2 m | open frontage | Building directory and wayfinding |
| Atrium | Atrium Social Lounge | atrium-lounge | 14 × 7 m | open frontage | Open social seating and coffee |
| Atrium | Atrium Bar & Coffee | atrium-bar | 8 × 6 m | open frontage | Drinks and coffee service |
| Atrium | Atrium Stage & Events | atrium-stage | 8 × 7 m | open frontage | Music, talks and social events |
| Atrium | Atrium Restrooms | atrium-restrooms | 8 × 5 m | open frontage |  |
| Atrium | Covered Arrival Porch | arrival-porch | 12 × 5 m | open floor |  |
| Atrium | Fashion Wing | fashion-wing | 44 × 36 m | open floor |  |
| Atrium | Fashion Wing Lounge | fashion-lounge | 12 × 8 m | open frontage | Central lounge and meeting point |
| fashion wing | Maison Atelier | fashion-atelier | 14 × 9 m | illuminated-portal | Boutique browse, fitting and purchase |
| fashion wing | Sole Studio | fashion-footwear | 14 × 9 m | display-front | Shoe fitting and purchase |
| fashion wing | Vault Accessories | fashion-accessories | 14 × 9 m | glazed-frontage | Accessories display and purchase |
| fashion wing | Glow Beauty Hall | fashion-beauty | 14 × 9 m | arch | Beauty retail and makeover counter |
| fashion wing | Velvet Salon & Barber | fashion-salon | 14 × 9 m | double-doors | Hair and barber appointments |
| fashion wing | The Fitting Rooms | fashion-fitting | 14 × 9 m | storefront | Private fitting suites |
| Atrium | Dining Wing | dining-wing | 44 × 36 m | open floor |  |
| Atrium | Dining Wing Lounge | dining-lounge | 12 × 8 m | open frontage | Central lounge and meeting point |
| dining wing | Ember Grill | dining-grill | 14 × 9 m | arch | Table dining, open grill counter |
| dining wing | Noodle Bar | dining-noodle | 14 × 9 m | storefront | Counter dining and takeaway |
| dining wing | Patisserie Lumière | dining-patisserie | 14 × 9 m | display-front | Pastry counter and tea service |
| dining wing | Meridian Coffee Roastery | dining-roastery | 14 × 9 m | glazed-frontage | Coffee bar, tasting flight |
| dining wing | Food Court | dining-food-court | 14 × 9 m | broad-opening | Six food counters and shared seating |
| dining wing | Cellar & Wine Room | dining-wine-room | 14 × 9 m | illuminated-portal | Wine tasting and bottle shop |
| Atrium | Entertainment Wing | entertainment-wing | 36 × 44 m | open floor |  |
| Atrium | Entertainment Wing Lounge | ent-lounge | 8 × 12 m | open frontage | Central lounge and meeting point |
| entertainment wing | Arcade Hall | ent-arcade | 9 × 14 m | illuminated-portal | Arcade cabinets and high-score wall |
| entertainment wing | Karaoke Suites | ent-karaoke | 9 × 14 m | double-doors | Bookable karaoke rooms |
| entertainment wing | Billiards & Pool Hall | ent-pool-hall | 9 × 14 m | arch | Six pool tables, rack hire |
| entertainment wing | Meridian Cinema | ent-cinema | 9 × 14 m | display-front | Screenings and watch parties |
| entertainment wing | Live Stage | ent-live-stage | 9 × 14 m | broad-opening | Live music, open mic and DJ sets |
| entertainment wing | Table Games Lounge | ent-games-lounge | 9 × 14 m | glazed-frontage | Board games, cards and tournaments |
| Atrium | Lifestyle Wing | lifestyle-wing | 36 × 44 m | open floor |  |
| Atrium | Lifestyle Wing Lounge | life-lounge | 8 × 12 m | open frontage | Central lounge and meeting point |
| lifestyle wing | Home & Living | life-home | 9 × 14 m | display-front | Furniture preview for suites |
| lifestyle wing | Concept Store | life-concept | 9 × 14 m | glazed-frontage | Rotating designer collection |
| lifestyle wing | Wellness Studio | life-wellness | 9 × 14 m | arch | Yoga and stretch classes |
| lifestyle wing | Meridian Bookshop | life-bookshop | 9 × 14 m | storefront | Books, reading corner and signings |
| lifestyle wing | Corner Provisions | life-convenience | 9 × 14 m | broad-opening | Everyday goods and snacks |
| lifestyle wing | Services & Repairs | life-services | 9 × 14 m | double-doors | Repairs, tailoring and parcel desk |

The `grand-atrium` hall itself is the 41st shell and the floor's arrival room.

## 5. Multiplayer shells

Floor 1 has **41 shells**: the Grand Atrium, the arrival porch, seven atrium
rooms (reception, concierge, guest services, lounge, bar, stage and restrooms),
four wing halls, four wing lounges and 24 destinations. The whole building is
now 471 shells (was 483).

- Arrival shell: `meridian.l1.grand-atrium`.
- Capacity: 131 people in the atrium shell, 60 per wing, destination capacity
  from the existing category and area rules.
- Access: public for every Floor 1 shell. The plan declares `access: 'public'`
  on the service-category desks and restrooms.
- Presence is fenced by shell. The atrium, each wing and each destination are
  separate rooms; two players in different wings never see each other.
- Entry and exit use the same door. `shellForDoor('meridian.l1.<destination>')`
  resolves the destination and returns the wing it opens onto, so the exit
  lands at the same entrance the player used.
- The wing halls connect to the atrium through broad openings; a destination
  connects to its wing. No per-room server or second city instance is added.

## 6. Lifts, stairs and escalators

The approved floor has **two lift banks of four cars** in the atrium core.
Every car is its own shell, capped at **ten people**.

| Bank | Cars | Serves | Position |
| --- | --- | --- | --- |
| Lift Bank A | 4 | Lower Level, L1, L2–L9, Roof | Back side, behind the front desk |
| Lift Bank B | 4 | L2–L9, Roof | Front side, facing the atrium |

The banks are integrated with `scripts/elevators` through
`createMeridianElevators()`: the bank list, car shells, spawns and capacity come
from the plan. Floor 1 has **no stairs and no escalators**; the old core and
escalator pair no longer serve L1, and their serving lists and geometry are
removed from the floor.

## 7. Building map and navigation

- `shared/building-map.mjs` builds Floor 1 from the same plan rectangles.
- Scenes: `lobby` draws the whole floor; `fashion-wing`, `dining-wing`,
  `lifestyle-wing` and `l1-entertainment-wing` draw one wing each. The legacy
  `boutique`, `food_court`, `resort-wing` and `offices` locations now point at
  the approved wings.
- The routing graph follows each bank's declared service range, so a route from
  the Grand Atrium reaches every level, including the Roof.
- Search finds the Atrium, the wings and their destinations by name.

## 8. Geometry, furniture and lighting

- `src/game/resort/meridianAtrium.ts` builds the 36 m atrium: travertine and
  bronze floor, medallion, four wing portals, both lift portals, directory
  totem, olive trees and upper gallery rings.
- `src/game/resort/resortBuilding.ts` builds the floor from the plan: plates,
  perimeter walls, ceilings, destination walls with their declared entrances,
  furniture per room theme, seats, collision and interaction anchors.
- Destination finishes use the existing `themeFor` and `finishRoom` path, so
  each wing reads differently by flooring, wall finish and light mood.
- The isometric camera still hides ceilings and the walls the camera cuts.

## 9. Tests

| Check | Result |
| --- | --- |
| `node --test server/test/meridian-floor1.test.mjs` | pass — plan, inventory, shells, lifts, transitions, capacity |
| `node --test server/test/meridian-shells.test.mjs` | pass |
| `node --test server/test/meridian-multiplayer.test.mjs` | pass — real two-client shell occupancy |
| `node --test server/test/building-map.test.mjs` | pass — routes, search, wings |
| `node --test server/test/hotel-architecture.test.mjs` | pass |
| `npm run check:meridian-shells` | pass — 471 shells, 0 problems |
| `npm run check:elevators` | pass |
| `npx tsc --noEmit` | pass |

The multiplayer checks are run against the real local API and realtime gateway
with separate accounts and separate WebSocket connections.

## 10. Verification and limits

Verified: the structural gates, the shell registry, the two-client shell tests,
the lift module integration, the map routes and the TypeScript build.

### Area sheets

These are top-down plan drawings generated from the canonical plan by
`node scripts/render-floor1-areas.mjs`, then captured as PNG. They show the
approved room rectangles, entrance frontages, lift banks and dimensions.

![Grand Central Atrium](screenshots/floor1-atrium.png)
![Fashion Wing](screenshots/floor1-fashion-wing.png)
![Dining Wing](screenshots/floor1-dining-wing.png)
![Entertainment Wing](screenshots/floor1-entertainment-wing.png)
![Lifestyle Wing](screenshots/floor1-lifestyle-wing.png)

Not verified: **3D rendered screenshots.** The cloud browser loads the capture
page but `Page.captureScreenshot` times out because the WebGL scene never yields
a frame in this VM; the same limitation is recorded in
`docs/MERIDIAN-INTERIOR-DESIGN.md`. The geometry, furniture, collision and
walkability are machine-checked, but nobody has looked at the built floor as an
image yet. A live two-device session on production and real touch devices were
also not tested. The city exterior is still the earlier three-wing composition;
it does not yet show the plus footprint. The blueprint PDFs are not in this
repo.

## 11. Files

| File | Change |
| --- | --- |
| `shared/meridian-floor1.mjs` | New canonical Floor 1 plan, inventory, lifts and gate |
| `shared/resort-architecture.mjs` | L1 entry uses the approved plan; two lift banks; stairs/escalators removed from L1 |
| `shared/meridian-shells.mjs` | Floor 1 shells, capacities, access, wing-aware doors |
| `shared/meridian-room-design.mjs` | Atrium design override moved to the new shell |
| `shared/building-map.mjs` | Floor 1 scenes, cores, routes and validation |
| `scripts/elevators/shells/meridian.mjs` | Two Floor 1 banks of four cars |
| `src/game/resort/meridianAtrium.ts` | New 36 m atrium geometry |
| `src/game/resort/resortBuilding.ts` | Plan-driven Floor 1 geometry, entrances, lifts |
| `src/game/meridianExterior.ts` | Atrium lantern reads the new atrium |
| `src/components/RoomViewport.tsx` | Dev capture poses for the atrium and wings |
| `server/test/meridian-floor1.test.mjs` | New Floor 1 acceptance tests |
| Updated tests | Shells, hotel architecture, building map, multiplayer, elevators |
| `docs/meridian-shells.json` | Regenerated registry |
| `scripts/render-floor1-areas.mjs` | Plan sheets for the atrium and four wings |
| `docs/screenshots/floor1-*.png` | Area sheets used in this document |
