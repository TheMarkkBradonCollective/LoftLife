# Meridian Floor 2 — visual and runtime QA

Date: 9 December 2026. Branch: `freebuff/3cbab2a35250f78b8f65d36a`.
This pass checks the built Floor 2 in the running game. No deploy, no merge.

## Method

- Build: Vite dev server on port 3005, Playwright browser at 1280 × 720, quality tier `low`
  (still renders the full room shell and furniture).
- Still mode: `?dev=capture-interior&shot=l2-<room>&room=<room>#/play/city`.
  A recorded camera stands inside the room on its entrance side.
- Runtime: `node --test` over the shell, stairs, map, door-collision and multiplayer suites, plus a
  new WebSocket walk of all 25 L2 shells with two staff clients.
- Mobile: the same build at 390 × 844 in the browser, screenshot below.

## All 25 L2 shells

Each still is the built room shell, not a drawing.

| # | Shell | Still | Result |
| --- | --- | --- | --- |
| 1 | Entertainment Lobby | ![Lobby](./screenshots/floor2-casino-entry.png) | Pass |
| 2 | Arcade & Competition Hall | ![Arcade](./screenshots/floor2-arcade-hall.png) | Pass, close view |
| 3 | Live Music Venue | ![Music](./screenshots/floor2-music-venue.png) | Pass, stage close view |
| 4 | Event Space | ![Event](./screenshots/floor2-ent-event-space.png) | Pass after fix |
| 5 | Social Bar | ![Bar](./screenshots/floor2-ent-bar.png) | Pass after fix |
| 6 | Theatre Foyer | ![Foyer](./screenshots/floor2-theatre-foyer.png) | Pass |
| 7 | Theatre Restrooms | ![Restrooms](./screenshots/floor2-theatre-restrooms.png) | Plain service room |
| 8 | Meridian Theatre | ![Theatre](./screenshots/floor2-theatre.png) | Pass, auditorium view |
| 9 | Theatre Backstage | ![Backstage](./screenshots/floor2-theatre-backstage.png) | Pass |
| 10 | Nightclub Entrance | ![Club entry](./screenshots/floor2-club-entry.png) | Pass |
| 11 | Meridian Nightclub | ![Nightclub](./screenshots/floor2-nightclub.png) | Pass |
| 12 | Nightclub Lounge | ![Club lounge](./screenshots/floor2-club-lounge.png) | Pass |
| 13 | VIP Lounge | ![VIP](./screenshots/floor2-vip-lounge.png) | Pass |
| 14 | Casino Promenade | ![Promenade](./screenshots/floor2-casino-promenade.png) | Pass |
| 15 | Gaming Hall | ![Gaming](./screenshots/floor2-gaming-hall.png) | Pass after camera fix |
| 16 | High-Limit Salon | ![High limit](./screenshots/floor2-high-limit.png) | Pass |
| 17 | Private Gaming Salon 1 | ![Private 1](./screenshots/floor2-private-room-1.png) | Pass after fix |
| 18 | Private Gaming Salon 2 | ![Private 2](./screenshots/floor2-private-room-2.png) | Pass after fix |
| 19 | Chip Cashier | ![Cashier](./screenshots/floor2-cashier.png) | Pass |
| 20 | Cannabis Lounge Promenade | ![Cannabis entry](./screenshots/floor2-cannabis-entry.png) | Pass |
| 21 | Cannabis Lounge | ![Cannabis](./screenshots/floor2-cannabis-lounge.png) | Pass after fix |
| 22 | Cannabis Social Lounge | ![Salon](./screenshots/floor2-cannabis-salon.png) | Pass |
| 23 | Cannabis Gathering Room 1 | ![Gathering 1](./screenshots/floor2-cannabis-private-1.png) | Pass |
| 24 | Cannabis Gathering Room 2 | ![Gathering 2](./screenshots/floor2-cannabis-private-2.png) | Pass |
| 25 | Cannabis Lounge Store | ![Store](./screenshots/floor2-cannabis-service.png) | Pass |

## Destination stills

The ten requested destinations are in the set above: Theatre (#8), Nightclub (#11), Casino Gaming
Hall (#15), Cannabis Lounge (#21), Arcade (#2), Live Music Venue (#3), Event Space (#4), Social Bar
(#5), VIP Lounge (#13) and Entertainment Lobby (#1). They are also shown in
[MERIDIAN-FLOOR-2.md](./MERIDIAN-FLOOR-2.md).

## Visual defects found and fixed

1. **Event Space was furnished as a spa.** The spa name test used `includes('spa')`, and the word
   "space" contains "spa". The room got treatment beds and a "Sit at Treatment Bed" prompt. Fixed
   with a word-boundary test in `resortBuilding.ts` and `meridianFinish.ts`. The room now has
   banquet rounds, chairs, a stage and a screen.
2. **Arcade was built as an arena.** "Arcade & Competition Hall" matched `competition` before
   `arcade`, so it got the giant arena screen. The arcade test now runs first.
3. **Front wall was guessed, not read.** Centre rooms are surrounded by the lobby plate, so the
   circulation guess could pick the outer wall. The stage and shopfront faced the wrong way and a
   white opening showed on an outer wall. A declared door is now the front; on L2 it is the only
   opening, so no hole opens to the sky.
4. **Social Bar and Cannabis Lounge looked empty.** The bar now has side banquettes, high tables
   and a bottle shelf. Every cannabis lounge now gets facing sofa pairs, low tables, corner
   planters and a vapour counter. The Live Music Venue gets a dark stage screen with a bronze
   frame, a lit strip, side banquettes and a dance floor.
5. **Private Gaming Salons had no game.** They matched the sofa "VIP" theme. They now match the
   gaming table kit and show a felt table with stools.
6. **Capture avatars.** A late guest outfit could appear as a bare body in a still. The player model
   is hidden in L2 capture mode, so the room is the subject.

## Entrances, furniture and lighting

- Every destination still shows its entrance, floor, furniture and lighting. The lobby still shows
  the theatre front and the exit prompt.
- Doors were checked at runtime by the door-collision suite: 10/10 pass, including lobby and
  elevator approaches. The earlier door-only opening change broke that suite; the fix keeps the
  circulation opening on other floors and uses the door only on L2.
- Lighting follows each design: theatre 120 lux, nightclub 45, gaming 150, cannabis 90, arcade 190,
  event 240, bar 100, VIP 60, music 55.
- Audio zones unchanged: lobby, theatre, nightclub, casino, cannabis, arcade, live music, event,
  bar and VIP. `l2AudioZoneAt()` tests pass at all five anchors.

## Runtime: all 25 shells and occupancy

`server/test/meridian-multiplayer.test.mjs`, new test "floor 2 QA: all 25 shells accept occupancy":

- All 25 shells accept a first staff occupant with the registry capacity.
- A second client joins the same shell and the count becomes 2; the first client is told who joined.
- Every exit id published by a shell resolves to a real shell.
- Each client returns to the L1 arrival between rooms, so occupancy is clean and separate.
- Result: 7/7 multiplayer tests pass, including the 25-shell walk.

## Elevators

- `lift-atrium-north` and `lift-atrium-south` both serve L2.
- The L2 arrival publishes lift exits to B1, L1 and L3–L9 plus the roof.
- The stair graph has no L2 landing. `validateArchitecture()` and the stairs test pass.

## Desktop and mobile

- Desktop: all 25 stills at 1280 × 720; the game runs, prompts appear and the map matches.
- Mobile: the same build at 390 × 844 loads, renders the lobby and the HUD, and has no horizontal
  page scroll (`scrollWidth` 390).

![Mobile lobby](./screenshots/floor2-mobile-lobby.png)

Mobile defects found in this pass, now fixed by the integrated HUD:

- The location title wraps to two lines at 390 px and sits close to the voice control. It is one
  line in the integrated build, clear of the voice control.
- The bottom-centre interaction hint overlapped the vitals panel. The touch HUD places the prompt
  in the action cluster, clear of vitals.
- The minimap action row sat tight against the vitals panel. Vitals are bottom-right and the
  minimap with its MAP/FLOOR row is bottom-left at 390 × 844 and 844 × 390.

Re-checked on the integrated branch at 390 × 844 portrait and 844 × 390 landscape: no overlap,
no horizontal scroll (`scrollWidth` equals the viewport width).

## Remaining visual gaps

- Theatre still is the auditorium from the back rows; the stage is above the frame.
- Theatre Restrooms still is a plain white service room with no visible fixture.
- The private salon table top reads as a crescent from the capture angle.

The Arcade capture now uses its own shell id (`arcade-hall`), so the still frames the cabinet hall
instead of the gaming-hall arrival. The Live Music Venue camera stands at the door and looks down
the room instead of at the stage from one side.

## Checks

- `npm test`: 627 tests, 627 pass, 0 fail.
- `node --test server/test/meridian-multiplayer.test.mjs`: 7 pass.
- `node --test server/test/door-collision.test.mjs`: 10 pass.
- `npx tsc --noEmit`, `npm run lint`, `npm run build`: exit 0.
- Commit: `b503a09` on `freebuff/3cbab2a35250f78b8f65d36a`.

Not deployed, not merged.
