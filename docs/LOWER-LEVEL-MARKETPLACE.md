# Lower Level Marketplace — delivery 1

**Status:** implemented in source on `freebuff/7499a6b12e3a36bb24a23a88`. Build, typecheck, 620
automated tests and every gate except the pre-existing documentation gate pass. **Not deployed, not
merged.** No screenshot was captured: see §6.

**Source of truth:** [plan.md](../plan.md) §11 (Lower Level, henceforth LL) and
[docs/WHOLE-BUILDING-ARCHITECTURE.md](WHOLE-BUILDING-ARCHITECTURE.md).

---

## 1. What the Lower Level is now

| Item | Value |
| --- | --- |
| Name | Lower Level Marketplace (`LL`; `b1` remains the id tag) |
| Footprint | one square plate, **124.0 m × 124.0 m**, 15,376 m², centred on the building (x −62…62, z −62…62) |
| Clear height | 5.0 m (matches `BASEMENT_HEIGHT`) |
| Public halls | 9 shells |
| Destinations | 43 shells |
| Shells on the level | **52** (of 485 in the building) |
| Vertical circulation | Bank A only — four cars in the two atrium shafts, full range LL → Roof. No stairs, no escalators |
| Street / transit way in | LoftLine Metro Concourse, south wall, 12 m opening |
| Plan module | `shared/lower-level-marketplace.mjs` (the one source; the rest re-exports it) |

The level is a cross inside a square: a 32 m central promenade with the lift lobby at its north
end, three cross promenades and the Metro hall at the south. Two rows of destinations face each
cross promenade, and every destination opens onto a public hall through one designed entrance.

## 2. Destination and shell inventory

| District | Halls | Destinations |
| --- | --- | --- |
| Marketplace Promenade (arrival) | `market-promenade`, `market-lift-lobby` | — (kiosks, seating, lift landing) |
| Fashion Row (west) | `home-promenade`, `market-cross-west` | 14: Atelier Row, Denim House, Footwear Hall, Accessories Gallery, Tailoring & Alterations, Preview & Fitting Rooms, Meridian Boutique, Contemporary Edit, Evening & Occasion, Resortwear, Fashion Stockroom, Fashion Lounge, Design Studio, Prow Salon |
| Beauty Row (east) | `market-cross-east` | 11: Meridian Hair Salon, Barber Room, Makeup Atelier, Style Studio & Customisation, Beauty Retail, Beauty Waiting Lounge, Nail Studio, Fragrance Hall, Beauty Stockroom, Treatment Rooms, Prow Beauty Lounge |
| Home & Living (south-west) | `market-cross-south` | 4: Furniture Showroom, Living & Bedroom Hall, Interior Design Showroom, Lighting Atelier |
| Food & Social (south-east) | `market-cross-south` | 5: Marketplace Food Hall, Arcade & Social, Arcade Bar, Metro News & Goods, Metro Sundries |
| Metro Concourse (south) | `market-metro-hall` | — (LoftLine gates, departures board, street entrance) |
| Marketplace Support (north) | `market-dock-corridor`, `market-rear-link` | 8: Marketplace Storage, Staff Facilities, Marketplace Restrooms, Maintenance & Plant, Loading Dock, Food Hall Kitchen, Rotating Vendor Hall, Specialty Retail |

Every destination keeps its approved name and its existing shell id (`meridian.b1.<space>`), so
doors, directory entries, saved references and tests that name them still resolve. Only the
rectangle, the entrance and the level plate changed.

Entrance types: `storefront` (recessed glazed shop window), `glazed` (full-height glass shopfront),
`portal` (broad food-hall / social opening) and `service` (plain back-of-house leaf).

## 3. Doors, spawns and multiplayer

- `shared/meridian-shells.mjs` now derives, per shell, its **doors**: `doorId`, wall, width,
  frontage kind, `fromShell` (the hall the door opens onto), `inside` and `outside` spawn points
  (`SPAWN_YAW`, 1.4 m from the leaf). A door's spawn is computed from the plan door, never written
  by hand.
- `resolveDoorTransition()` is one shared decision for the Node gateway, the Durable Object and the
  tests: a door must belong to the requested shell; access and capacity come from
  `resolveShellEntry()`; the spawn is that door's own inside point.
- Gateway (`server/realtime.mjs`) and Worker (`src/cloudflare/realtime.ts`) accept
  `{ t:'shell', shell, doorId }` and `{ t:'shell', exit:true }`, store the used door on the
  connection, send the spawn in `shell_state`, and place the presence pose at that spawn.
- Client: `enterShell(shellId, doorId)` and `exitShell()` in `src/net/realtime.ts` and
  `src/session.tsx`; `RoomViewport` applies the server landing point once per transition; the
  marketplace's entrance anchors carry `enters`/`doorId`, so using a frontage is a real shell
  transition and the exit returns to the same door.
- The Metro hall, promenade, cross promenades and service aisles are open halls: they are entered
  through their opening, so they carry no door spawn, and their exits keep working.

## 4. Geometry, lighting and furniture

- `buildMarketplace()` builds from the new plan: one 124 m square floor, perimeter walls, a ceiling
  with 34 light fittings, room walls with a real opening for every plan door, and per-room
  furnishing from the existing Meridian kit.
- Each destination gets a built entrance: piers, header, glazing for shopfronts, a threshold band,
  and a range-gated interaction anchor that enters that shell.
- Five vendor kiosks stand on each side of the promenade; the LoftLine gate line, departures board
  and gate band sit in the Metro hall; Bank A's two lift banks (two cars each) stand on the real
  atrium shafts with call anchors.
- Shell isolation, cutaway and ceiling rules are unchanged: the level uses the existing
  `shellGeometry` units, so an entered shop is alone with its occupants.

## 5. Tests

New: `server/test/lower-level-marketplace.test.mjs` — 7 tests, all pass.

| Test | Proves |
| --- | --- |
| the Lower Level is the approved 124 × 124 m square | footprint, area, `validateLowerLevel()` clean |
| every destination has one designed entrance that opens onto a hall | 43 destinations, 9 halls, frontage types, entrance on its own wall and on a hall |
| Bank A has four cars, reaches the Roof, street entrance south | lift inventory and the Metro way in |
| the LL registry matches the plan and every door has both spawns | 52 shells, 43 doors, inside spawn inside the room, outside spawn outside it, `fromShell` a circulation shell |
| a door from another room is not accepted | door ownership |
| two players enter a shop through its door and leave through the same one | real gateway, real sockets: shared shell instance, occupancy 2, `from` and `doorId` broadcast, exit spawn just outside the same door, occupancy projection |
| a refused door keeps the player in the room they were in | `door_not_found` refusal, no move |

Updated for the approved plan: `server/test/hotel-architecture.test.mjs` (LL label, square plate,
Bank A only, no escalators), `server/test/meridian-shells.test.mjs` (485 shells, LL 52),
`server/test/building-map.test.mjs` (no LL stair node, LL lift chain),
`scripts/elevators/tests/elevator-system.test.mjs` (LL label, wing banks start at L1).

Checks run in this workspace:

```
npx tsc --noEmit                      pass
npm test                              620 tests, 620 pass
npm run check:meridian-shells         485 shells, OK
npm run check:meridian / check:hotel / check:interiors / check:worlds / check:elevators   pass
npm run build                         pass
npm run check:docs                    FAIL — pre-existing: plan.md does not state "ten-level" (fails on main too)
```

## 6. Visual QA pass (in-game stills)

The floor was run in the real client: guest sign-in, `marketplace` location, player camera
(`viewMode: play`), desktop 1280×800 and a handheld 412×915 viewport. The stills are in
[docs/qa](qa/). They are WebGL frames of the running game, not renders.

| Still | Shows |
| --- | --- |
| `ll-01-overview.png` | the floor from 185 m: square plate, both rows, the south hall |
| `ll-02-arrival-promenade.png` | the promenade from the arrival end |
| `ll-03-lift-lobby.png` | the lift lobby and Bank A |
| `ll-04` … `ll-09` | Fashion Row, Beauty Row, Home & Living, Food & Social |
| `ll-10-metro-hall.png` | gates, departures board and the street doors |
| `ll-11-support-aisle.png` | the north service aisle |
| `ll-12` … `ll-14` | the three cross promenades |
| `ll-15`, `ll-16` | storefront and entrance close-ups |
| `ll-20` … `ll-22` | the door prompt, the room behind it, the view after the key |
| `ll-31` … `ll-33` | the same floor on a handheld viewport |

### Defects found and fixed in this pass

1. **Every shop was a dark hole.** The room behind a doorway is its own shell and is hidden from
the street, so 43 openings read as black voids. Each entrance now has a lit display inside the
opening: a coloured backdrop, two plinths with goods and a warm light strip, built in the shared
level so it shows from the street.
2. **No shop names.** Each entrance now carries the destination name on a lit sign over the header.
3. **Sign text fell off the canvas.** `signTexture` drew lines at their full size even when the
board was too short, so the Metro board showed an empty gold frame. The type now shrinks to fit.
4. **Kiosks were bare counters.** They are now stalls: counter, four posts, a lit canopy, goods and a
name sign, and they sit at the sides of the promenade instead of on the walking line.
5. **The street opening was a black hole.** The 12 m Metro street doors now have piers, glazing and a
dim lit night panel with lamps behind them.
6. **The departures board hung mid-hall.** It is smaller and now sits over the gate line.
7. **The threshold band read as a white ramp.** It is a dark flush threshold now.

### Second pass: shell interiors, gaps, ceiling, signage, exit, handheld

| Blocker | What was wrong | What changed | Evidence |
| --- | --- | --- | --- |
| Empty destination interiors | The room kit was thin: a table and a rail in a bare shell | Every destination shell now gets its own dressing: a shelving run opposite the door, the destination name on the back wall, two plinths with goods, a rug and a pendant, all inside the shell unit (`dressMarketplaceShell`) | `final/interior-fashion-atelier.png`, `final/interior-beauty-salon.png` |
| Black gaps in the halls | Internal walls stopped at 3.34 m under a 4.88 m slab, and service doorways had no leaf | Walls now reach the plate ceiling (`roomWallHeight = height - 0.2`); every service door has a solid leaf, a handle and a name plate | `final/03-north-aisle.png`, `final/11-service-door.png` |
| Ceiling went black in the middle | The 124 m ceiling was one quad, so its lighting was read at four corners | The ceiling slab is segmented (6 m) and its own warm glow is stronger, so a large hall stays lit | `final/01-promenade.png` |
| Signage unverified | The capture browser had no fonts, so canvas text could not render | The capture host now loads DejaVu through fontconfig. Signage renders and fits: shop names, `ATELIER ROW` inside the room, and the full LoftLine departures board | `final/09-metro-board.png`, `final/10-entrance.png` |
| No exit from a shell | `exitShell()` existed but nothing in the UI called it | Escape leaves a room shell, and a `Leave <destination> · Esc` control sits at the top of the screen while inside a room shell (not in the open halls) | see open defect 1 |
| Handheld HUD | The map panel and stick covered much of a 412 x 915 view | Hotspot picks the phone map at 104 x 84 with compact actions, and the phone stick scale is capped at 0.82 | `final/mobile-*.png` |

Entry and exit were walked for the whole level in one run; each result is in
`docs/qa/final/report.json` (`entries[]`: label seen, room entered, distance from the door after
Escape).

### Open defects (block a merge)

1. **The exit does not clear the room state.** Escape moves the avatar back to the doorway
(distance 2.9-4.4 m from the door probe), but `shellId` stays set and the `Leave` control stays on
screen, so the client still believes the player is in the room. The exit spawn also lands nearer
the door than the plan's outside point. This must be fixed before merge.
2. **Three support destinations do not open from the street.** `market-kitchen`, `market-vendors`
and `market-specialty` answered `Ride Elevator` or no action, because a lift or exit anchor is the
nearer action at their doors. Their entrance anchors need to win inside the service aisle.
3. **Some interiors show a black window band.** `final/interior-beauty-salon.png` has a dark strip
across the back wall at shelf height, where a window opening looks onto the hidden street.
4. **Bank A is still weakly modelled.** The lift lobby shot shows a plain bank block; the cars,
jambs and indicator are there but the surround needs depth against the wall.
5. **Two-player capture is partial** (see the note under the report). Shared occupancy and the
socket-level door pair pass in tests; live two-client screenshots are only partly captured.

**Result: still not ready to merge.** The interiors, gaps, ceiling and signage are fixed and
shown; the exit state and the three blocked entrances are not.

## 7. Files changed

| File | Change |
| --- | --- |
| `shared/lower-level-marketplace.mjs` | **new** canonical LL plan, districts, 43 destinations with entrances, 9 halls, Bank A, the level gate |
| `shared/resort-architecture.mjs` | level 0 uses the LL plan; Bank A only below L1; empty escalator table; LL validators; LL label |
| `shared/meridian-shells.mjs` | shell doors with inside/outside spawns, `resolveDoorTransition`, door exports, LL label, no escalator exits |
| `server/realtime.mjs` | door-aware transitions, stored entry door, server-authoritative spawn, `shell_state` carries door and spawn |
| `src/cloudflare/realtime.ts` | the same rules on the Durable Object |
| `src/net/realtime.ts`, `src/session.tsx` | `enterShell(shellId, doorId)`, `exitShell()`, `shellSpawn` |
| `src/components/RoomViewport.tsx` | applies the landing spawn; entrance anchors enter a shell |
| `src/App.tsx` | wires the entrance handler and the spawn state |
| `src/game/resort/resortBuilding.ts` | LL geometry: storefronts, entrance anchors, kiosks, Metro hall, Bank A banks, `front` on plan spaces |
| `server/test/lower-level-marketplace.test.mjs` | **new** plan, registry and multiplayer tests |
| `server/test/hotel-architecture.test.mjs`, `server/test/meridian-shells.test.mjs`, `server/test/building-map.test.mjs`, `scripts/elevators/tests/elevator-system.test.mjs`, `scripts/elevators/core/index.mjs`, `scripts/elevators/shells/meridian.mjs` | updated to the approved plan |
| `docs/meridian-shells.json` | regenerated registry (485 shells) |

## 8. Known gaps and decisions for you

1. **Screenshots and live play are missing** (§6). The floor has not been seen in a browser, on a
   phone or with two devices.
2. **The rest of the building still uses the earlier envelope.** L1/L2 are plus-shaped inside a
   212 × 144 m plan, not inside the 124 m square, and L3–L9 still use the gallery spine. That is
   the other floors' own assignments; the LL is coherent on its own and the plan gate enforces its
   square.
3. **The lift module still models six banks / ten cars.** The LL plan states Bank A's four cars on
   the two real atrium shafts and Bank B (L2–L9) separately; the whole-building four-per-bank
   change is the lift assignment, not this one.
4. **`npm run check:docs` fails on `main`** ("plan.md does not state ten-level"). Not introduced
   here and not fixed, because plan.md is not part of this assignment.
5. Door leaves are visual only: an entrance is used through its range-gated anchor, not by tapping
   the leaf mesh. A tap-the-leaf rig is a client follow-up.
