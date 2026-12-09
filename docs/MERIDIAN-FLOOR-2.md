# Meridian Floor 2 — Entertainment

Floor 2 is the Meridian's entertainment level. It uses the approved **plus-shaped footprint**:
a square central lobby with four destination arms. This document records what is built, how each
room is entered, what each shell owns, and the evidence from the gates and the preview.

Status: implemented on this branch. Not deployed and not merged.

Visual and runtime QA (all 25 shells, defect list, mobile result):
[MERIDIAN-FLOOR-2-QA.md](./MERIDIAN-FLOOR-2-QA.md).

## Footprint

| Part | Rectangle (x, z, w, d) | Use |
| --- | --- | --- |
| Central plate | −36, −36, 72, 72 | Entertainment Lobby, arcade, live music, event space, social bar |
| North arm | −36, −62, 72, 27 | Theatre, foyer, backstage, restrooms |
| South arm | −36, 35, 72, 27 | Nightclub, club lounge, VIP lounge, entrance |
| West arm | −62, −36, 27, 72 | Casino: promenade, gaming hall, high-limit, private salons, cashier |
| East arm | 35, −36, 27, 72 | Cannabis Lounge: promenade, lounge, social salon, gathering rooms, store |

Total plate area 12,960 m². Floor-to-floor 12.0 m; clear height 10.2 m. The plus is entered at
the central lobby and at the south front. The level is served by lifts only; no stair connects to
Floor 2.

## Destinations

| Wing | Destination | Shell | Capacity |
| --- | --- | --- | --- |
| Centre | Entertainment Lobby | `meridian.l2.casino-entry` | 60 |
| Centre | Arcade & Competition Hall | `meridian.l2.arcade-hall` | 80 |
| Centre | Live Music Venue | `meridian.l2.music-venue` | 80 |
| Centre | Event Space | `meridian.l2.ent-event-space` | 120 |
| Centre | Social Bar | `meridian.l2.ent-bar` | 60 |
| North | Meridian Theatre | `meridian.l2.theatre` | 160 |
| North | Theatre Foyer | `meridian.l2.theatre-foyer` | 60 |
| North | Theatre Restrooms | `meridian.l2.theatre-restrooms` | 10 |
| North | Theatre Backstage & Dressing | `meridian.l2.theatre-backstage` | 10 |
| South | Meridian Nightclub (dance floor, DJ stage, gathering areas) | `meridian.l2.nightclub` | 120 |
| South | Nightclub Entrance | `meridian.l2.club-entry` | 60 |
| South | Nightclub Lounge | `meridian.l2.club-lounge` | 50 |
| South | VIP Lounge | `meridian.l2.vip-lounge` | 40 |
| West | Casino Promenade | `meridian.l2.casino-promenade` | 60 |
| West | Gaming Hall | `meridian.l2.gaming-hall` | 100 |
| West | High-Limit Salon | `meridian.l2.high-limit` | 60 |
| West | Private Gaming Salon 1 | `meridian.l2.private-room-1` | 80 |
| West | Private Gaming Salon 2 | `meridian.l2.private-room-2` | 80 |
| West | Chip Cashier | `meridian.l2.cashier` | 10 |
| East | Cannabis Lounge Promenade | `meridian.l2.cannabis-entry` | 60 |
| East | Cannabis Lounge | `meridian.l2.cannabis-lounge` | 90 |
| East | Cannabis Social Lounge | `meridian.l2.cannabis-salon` | 36 |
| East | Cannabis Gathering Room 1 | `meridian.l2.cannabis-private-1` | 36 |
| East | Cannabis Gathering Room 2 | `meridian.l2.cannabis-private-2` | 36 |
| East | Cannabis Lounge Store | `meridian.l2.cannabis-service` | 10 |

25 shells, all in the plus footprint, each with its own id, design, capacity, access rule and
networked presence fence. The full generated record is in
[meridian-shells.json](./meridian-shells.json).

Casino gaming uses **free virtual entertainment chips only**. There is no cash, no purchase and no
wager value anywhere in the casino scripts or furniture.

## Entrances

| From | To | Door |
| --- | --- | --- |
| L1 arrival, south front | Entertainment Lobby | `casino-entry` at z = 62.4, 3.0 m wide |
| Lobby | Arcade & Competition Hall | east wall at z = −24, 2.6 m |
| Lobby | Live Music Venue | west wall at z = −24, 2.6 m |
| Lobby | Event Space | north wall at x = −29, 2.6 m |
| Lobby | Social Bar | north wall at x = 29, 2.6 m |
| Lobby | Theatre Foyer | north wall at x = −7, 4.0 m |
| Lobby | Casino Promenade | west wall at z = 15, 4.0 m |
| Lobby | Cannabis Lounge Promenade | east wall at z = 15, 4.0 m |
| Lobby | Nightclub Entrance | south wall at x = −14, 4.0 m |
| Foyer | Theatre | proscenium opening, 4.0 m |
| Theatre | Backstage | west wall at z = −52, 1.4 m (staff only) |
| Nightclub Entrance | Nightclub | 4.0 m opening |
| Nightclub | Club Lounge | opening on the east side |
| Club Lounge | VIP Lounge | opening on the east side |
| Casino Promenade | Gaming Hall | 4.0 m opening |
| Gaming Hall | High-Limit Salon | 3.0 m |
| Gaming Hall | Private Salons 1 and 2 | 2.6 m each |
| Cannabis Promenade | Cannabis Lounge | 4.0 m |
| Cannabis Lounge | Social Salon, Gathering Rooms, Store | 2.6 m each |

Every public entrance is an interactive door or opening with a room prompt. Staff-only rooms are
marked in the registry and refuse public entry.

## Vertical transport

Floor 2 is lift-only. The level is removed from every stair `serves` list; the only vertical links
are the two atrium lift banks:

- `lift-atrium-north` at the lobby, north side.
- `lift-atrium-south` at the lobby, south side.

Both banks stop at Floor 2 and open into the Entertainment Lobby. The lift panel, the building map
and the stairs test all agree: `shared/stairs.mjs` has no L2 stair landing, and
`validateArchitecture()` rejects an L2 stair connection.

## Building map

`shared/building-map.mjs` draws Floor 2 as the plus: the central lobby, the four arm rooms, the
destination labels and the two lift stops. The map has no L2 stair marker. The directory in
`src/components/BuildingDirectoryModal.tsx` lists "Entertainment Floor 2" with the theatre,
nightclub, casino and cannabis lounge hint.

## Furniture, lighting and audio

- **Theatre:** 160 seats in raked rows, stage, proscenium, backstage dressing tables, foyer bar.
- **Nightclub:** dance floor, DJ stage with booth and screen, speaker stacks, banquettes and club
  lounge seating.
- **Casino:** gaming tables with chip trays, high-limit salon, two private salons, cashier counter
  and chip bar. Chips are virtual entertainment chips.
- **Cannabis Lounge:** low seating groups, coffee tables, planters, vapour counter, social salon,
  two gathering rooms and a store.
- **Centre:** arcade cabinets and a competition board, live-music stage, event rounds and screen,
  social bar with counter and banquettes, lobby seating and the level lighting rig.
- Lighting comes from `shared/meridian-room-design.mjs`: theatre 120 lux, nightclub 45, gaming 150,
  high-limit 110, cannabis 90/70, arcade 190, event 240, bar 100, VIP 60. Each shell has a mood and
  a colour temperature.
- Audio zones come from `shared/meridian-l2.mjs` and are wired through `shared/media.mjs`:
  `city/hotel/l2/lobby`, `/theatre`, `/nightclub`, `/casino`, `/cannabis`, `/arcade`,
  `/live-music`, `/event-space`, `/social-bar`, `/vip`. A player in the lobby hears the lobby mix;
  a player who crosses a door changes zone.

## Multiplayer results

`server/test/meridian-multiplayer.test.mjs` — 6 tests, all pass.

- Two clients in the same shell see each other; a client in the lobby and a client in the theatre do
  not.
- Shell capacity is enforced per room; the 26th player is refused while an existing occupant is
  never evicted.
- Access modes accept public, residents, guest, staff and owner as designed.
- Occupancy is de-duplicated across devices and cleans up on leave or disconnect.
- Both realtime authorities (Node and Durable Object) resolve entry through the same registry and
  the same rules.

`server/test/meridian-floor2.test.mjs` — 13 tests, all pass: plus bounds, four wings, central
lobby, 12.0 m floor-to-floor, 10.2 m clear, no L2 stairs, lift-only service, all 25 destination
shells present and reachable, destination audio zones and casino chip-only rule.

The rest of the suite and the gates are recorded in the delivery note at the end of this file.

## Screenshots

All 25 room shells use the interior capture mode:
`?dev=capture-interior&shot=l2-<room>&room=<shell>#/play/city`. Each still was captured in the
running game at 1280 × 720. The full 25-shell table is in the
[QA report](./MERIDIAN-FLOOR-2-QA.md#all-25-l2-shells).

| Destination | Still |
| --- | --- |
| Meridian Theatre | ![Theatre](./screenshots/floor2-theatre.png) |
| Meridian Nightclub | ![Nightclub](./screenshots/floor2-nightclub.png) |
| Gaming Hall | ![Gaming hall](./screenshots/floor2-gaming-hall.png) |
| Cannabis Lounge | ![Cannabis lounge](./screenshots/floor2-cannabis-lounge.png) |
| Arcade & Competition Hall | ![Arcade](./screenshots/floor2-arcade-hall.png) |
| Live Music Venue | ![Live music](./screenshots/floor2-music-venue.png) |
| Event Space | ![Event space](./screenshots/floor2-ent-event-space.png) |
| Social Bar | ![Social bar](./screenshots/floor2-ent-bar.png) |
| VIP Lounge | ![VIP lounge](./screenshots/floor2-vip-lounge.png) |
| Entertainment Lobby | ![Lobby](./screenshots/floor2-casino-entry.png) |

The capture camera stands inside the room on the lobby side and looks across it. The Lobby still
faces the theatre front. The stills are captured from the shell interior; the Social Bar, Live
Music Venue and Cannabis Lounge stills read sparse because their shell finish leaves open floor
around the seating, and the capture lights them at their design mood.

## Files changed

Shared plan and data:

- `shared/resort-architecture.mjs` — plus L2 plan, heights, clear height, L2 validators.
- `shared/meridian-shells.mjs` — L2 capacities, categories, access, arrival and exits.
- `shared/meridian-room-design.mjs` — per-shell L2 finishes and lighting.
- `shared/meridian-l2.mjs` — new destination and audio-zone inventory.
- `shared/media.mjs` — L2 acoustic-zone branch.
- `shared/stairs.mjs` — L2 removed from the stair graph.
- `shared/building-map.mjs` — L2 rooms, labels and lift-only transport.

Client:

- `src/game/resort/resortBuilding.ts` — L2 geometry, clear height, theatre/nightclub/casino/
  cannabis/lobby set pieces.
- `src/components/RoomViewport.tsx` — capture framing for `l2-*` destinations.
- `src/App.tsx` — L2 capture location, labels and hints.
- `src/components/BuildingDirectoryModal.tsx` — L2 directory entry.

Tests and artefacts:

- `server/test/meridian-floor2.test.mjs` — new L2 gate.
- `server/test/hotel-architecture.test.mjs`, `stairs.test.mjs`, `building-map.test.mjs`,
  `meridian-shells.test.mjs`, `meridian-geometry.test.mjs`, `meridian-design-studio.test.mjs`,
  `meridian-assets.test.mjs` — L2 expectations updated.
- `docs/meridian-shells.json`, `docs/architecture/A-02.svg` — regenerated.
- `docs/MERIDIAN-FLOOR-2.md` — this document.
- `docs/screenshots/floor2-*.png` — the ten stills above.

## Delivery note

- `npm run check:meridian-shells` — 479 shells, 0 problems.
- `npm test` — 627 tests, 627 pass, 0 fail (includes the L2, shells, stairs, map, door-collision
  and multiplayer suites).
- `npm run build` and `npm run lint` pass.
- Commit: `6acd50d` on `freebuff/3cbab2a35250f78b8f65d36a`.

Not deployed and not merged.
