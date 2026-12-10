# Meridian building makeover — audit and correction list

**Date:** 10 December 2026
**Branch:** `feat/meridian-building-makeover`
**Baseline:** `main` at `e09018cf` (PR #143 merged)
**Plan of record:** [plan.md](../plan.md) §11, especially §11.0 (locked design), §11.3
(circulation) and §11.4 (shared elevators).

This document is the audit and the floor-by-floor correction list that the makeover
starts from. It records what the code does now, where it differs from the plan, and
which differences are plan conflicts that need an owner decision before geometry
changes. Nothing here is marked complete unless it was seen in the running client.

---

## 1. Method

- Read `plan.md` in full, then the plan modules that the building is generated from:
  `shared/resort-architecture.mjs`, `shared/meridian-floor1.mjs`,
  `shared/meridian-l2.mjs`, `shared/meridian-residential.mjs`,
  `shared/lower-level-marketplace.mjs`, `shared/meridian-shells.mjs`.
- Ran the existing gates: `check:meridian`, `check:meridian-shells`,
  `check:elevators`, `check:interiors`, `npx tsc --noEmit`, `npm run build` and the
  full `node --test server/test/*.test.mjs` suite.
- Opened the running client in a browser (guest session, software WebGL) and took
  stills of the exterior, the L1 Grand Atrium, the Fashion Wing, the L2 Nightclub and
  the Roof pool deck. The capture routes are the project's own
  `?dev=capture-interior&shot=…` harness.
- Compared the shell registry against the plan's capacity table in §11.0.

**Not done in this audit:** no physical Android device, no second client, no
frame-time measurement, and no still of L3–L9 or the Lower Level.

---

## 2. Baseline result

| Check | Result |
| --- | --- |
| `check:meridian` | pass — 11 levels, 305 suites, 7 residential loops, 8 lift banks |
| `check:meridian-shells` | pass — 487 shells, 9,615 total capacity, designs agree |
| `check:elevators` | pass — 34 tests |
| `check:interiors` | pass — every furnished room non-empty, doorway clear, walkable |
| `npx tsc --noEmit` | pass |
| `npm run build` | pass |
| `node --test server/test/*.test.mjs` | 654 tests, 654 pass |

The registry totals match plan §11.0 exactly: **487 shells, 9,615 capacity**. The
per-room capacities in §11.0 (Grand Atrium 131, wings 60, Theatre 160, Nightclub 120,
Roof 140, and so on) also match the registry.

---

## 3. Plan conflicts (decided 10 December 2026)

These are places where the plan contradicts itself or the city, or where the plan
asks for something the current data model cannot hold without a decision. **No
geometry was changed for these items.**

1. **Exterior footprint — resolved.** plan.md §11.0 says the Lower Level, L3–L9
   and Roof are **124.0 m × 124.0 m square**, and only L1/L2 are plus-shaped. The
   approved G1 parcel is **212 m × 144 m** and holds the 124 m square. The
   exterior was rebuilt to that massing; the old 112.2 × 23.4 m three-wing block
   is gone. See [MERIDIAN-MAKEOVER-DECISIONS.md](MERIDIAN-MAKEOVER-DECISIONS.md) §1.
2. **Lift cabs — registry resolved, runtime open.** §11.4 says each cab is a
   shared room with a 10-person cap. The registry now holds **eight cab shells**
   (`meridian.lift.bank-a-1` … `bank-b-4`), so the totals are **495 shells /
   9,695 capacity** (plan.md updated). The cab shells are not yet wired into the
   gateway simulation or the cab renderer; the lift UI still teleports.
3. **L9 — resolved.** The plan's opening note said ten-level and "L9 is not
   built", while §11.0 and the code include L9 (34 shells, penthouses 901–924).
   The owner chose to keep L9; the plan text now says eleven levels.
4. **Roof — resolved.** §11.0 said "one shared Roof room shell" (140). The
   registry keeps that public room plus four enclosed service rooms (changing
   rooms, restrooms, plant, store) — 5 shells, 214 capacity. The plan text now
   names the service rooms explicitly.
5. **Door-initiated entry — implemented.** §11.2 requires a door tap to be the
   transition and the entry door to be remembered. `{ t:'shell', shell, doorId }`
   is stored per connection, entry spawns inside that door, exit spawns outside
   the same door, and a refused entry does not move the player. The Cloudflare
   authority was aligned with the Node authority and a 10-test suite was added.

---

## 4. Floor-by-floor corrections

Status words: **Met** = plan data and geometry exist and were seen or gated;
**Partial** = exists but a named gap remains; **Blocked** = needs a decision above.

### Lower Level (LL) — Marketplace

- Plan: one huge square Marketplace hall, Bank A core at the centre, every shop a
  separate room behind a storefront in the perimeter wall.
- Code: 52 shells, 1,776 capacity; `shared/lower-level-marketplace.mjs`; Bank A
  stops here.
- Corrections: visual pass of the promenade and storefronts; confirm the Bank A core
  reads as the centre of the hall; no city-level entrance exists (the plan does not
  require one).
- Status: **Partial** (not seen in this audit).

### L1 — Grand Atrium and four wings

- Plan: five primary rooms (Grand Atrium 131, four 44 × 36 m wings at 60 each), six
  wall-fronted destinations per wing, central lounge, clear circulation, front desk
  back-to-back with Bank A.
- Code: 41 shells; `shared/meridian-floor1.mjs` validates the plus footprint, equal
  wings, six destinations per wing, wall entrances and two four-car banks.
- **Defect found and fixed:** the open-plan lounge, bar, stage and desk shells were
  treated as enclosed rooms by the renderer. Entering one hid the whole hall and
  left a small island of furniture in black. Open-plan areas now keep their shell,
  capacity and occupancy but no longer isolate geometry.
- Remaining corrections: ceiling and lighting pass over the atrium and wings;
  entrance signage overlap at the lift portals; confirm every storefront threshold
  is walkable in the running client.
- Status: **Partial** — atrium and Fashion Wing seen and improved.

### L2 — Entertainment floor

- Plan: central public hall plus separate Casino, Cannabis Lounge, Theatre and
  Nightclub shells; gaming hall, arcade, live music, DJ/dance, social bar, event
  space and VIP lounge behind wall doors; 12.0 m floor-to-floor.
- Code: 25 shells; capacities match §11.0 exactly.
- Corrections: the Nightclub still reads as a dark box with an over-bright dance
  floor in the fixed capture. New booths, bar, panelling and stage steps were added
  in this branch, but the capture camera frames only the stage, so they were not
  seen. A lighting/exposure pass and a wider capture are still needed.
- Status: **Partial**.

### L3–L9 — Residences

- Plan: one rectangular-loop public hall per floor, central lift core, suites and
  one amenity per floor behind wall doors; every suite its own shell.
- Code: 55 shells on L3–L8, 34 on L9; 305 suites; loop and amenities validated.
- Corrections: none found in data. Not opened in a browser in this audit, so the
  visual quality of the loop, suite doors and amenities is unverified.
- Status: **Partial** (data met, visual unverified).

### R — Roof

- Plan: one shared Roof room with pool, large lounge and bar back-to-back with Bank
  A; Bank A only.
- Code: 5 shells (shared Roof 140 plus four service rooms); pool, bar, cabanas,
  loungers, fire lounge and perimeter rail are built.
- Corrections: the deck still has large undressed areas between the pool, bar and
  lounge; the fixed capture shows the bar and pool but not the lounge. A planting,
  paving and shade pass is still needed.
- Status: **Partial**.

---

## 5. What this branch changes

1. **Open-plan shells no longer isolate the hall.** `shared/meridian-shells.mjs`
   records `open` for plan spaces that stand on the hall floor, and
   `src/components/RoomViewport.tsx` skips geometry isolation for them. A new
   registry test covers the flag. This fixes the "floating room in black" defect in
   the Grand Atrium and the four wing lounges.
2. **Exterior visual pass** in `src/game/meridianExterior.ts`: deeper facade relief,
   stone cornice and floor bands, bronze mullions and fins, a lit entrance soffit
   with a second canopy, display bays, a crown band and roof lanterns. Footprint,
   wing positions and heights are unchanged.
3. **Venue interior pass** in `src/game/resort/meridianFinish.ts`: Nightclub booths
   with tables and candles, back bar with stools and pendants, wall panelling,
   stage steps and practical lights; music-venue side bar and acoustic panelling.
   Anchors, seats, blockers and the `finishRoom` contract are unchanged.

---

## 6. Evidence

| Still | File |
| --- | --- |
| Exterior before | [makeover-baseline-exterior.png](screenshots/makeover-baseline-exterior.png) |
| Exterior after | [makeover-exterior.png](screenshots/makeover-exterior.png) |
| L1 Grand Atrium after the open-plan fix | [l1-atrium.png](screenshots/l1-atrium.png) |
| L1 Fashion Wing | [makeover-floor1-fashion.png](screenshots/makeover-floor1-fashion.png) |
| L2 Nightclub | [makeover-l2-nightclub.png](screenshots/makeover-l2-nightclub.png) |
| Roof pool deck | [makeover-roof-pool.png](screenshots/makeover-roof-pool.png) |

The stills come from the running client in a guest session at desktop size with a
software renderer. They are not evidence for Android, touch input or frame rate.

---

## 7. Unfinished items and known defects

1. **Lift cabs are not shared rooms yet.** The module is tested but not wired into
   the registry, the server gateway or the client; the current lift UI still
   teleports. Blocked by conflict 2.
2. **Door-initiated entry and exit is not implemented.** Shells are still resolved
   from the pose; the entry door is not remembered. Blocked by conflict 5.
3. **Exterior massing does not match the 124 m square plan.** The parcel is large
   enough; the exterior must be rebuilt from the square plates. Awaiting the
   footprint decision.
4. **L9 and Roof wording conflicts** are unresolved (conflicts 3 and 4).
5. **Visual passes still needed:** Lower Level promenade, L2 lighting and exposure,
   L3–L9 loops and amenities, Roof deck planting and paving, atrium ceiling and
   signage overlap.
6. **No Android, two-client, or frame-time evidence** was produced.
7. **No stills of the Lower Level or L3–L9** were captured in this audit.

---

## 8. Second pass — 10 December 2026

After the owner approved all five decision-report options, this branch added:

| Work | State | Evidence |
| --- | --- | --- |
| Exterior rebuilt to 124 × 124 on the existing parcel | Done, seen in stills | `meridianExterior.ts`; exterior-124 day, night and entrance stills |
| Eight lift cab shells, 10 seats each | Registry done, gate passes | `meridian-shells.mjs`; 495 shells / 9,695 capacity |
| L9 and Roof wording in the plan | Done | `plan.md` update of 10 December 2026 |
| Door-tap entry, same-door return, refusal | Done in both authorities, 10 tests | `door-shell-transition.test.mjs` |
| L3–L9 loop lounges, L5 gym, Roof deck detail | Built; Roof seen, loop not framed | `resortBuilding.ts` |
| Lift cab simulation and cab renderer | **Not wired**; the lift UI still teleports | — |
| LL, L1 and L2 full visual pass | **Open**; Nightclub lighting still harsh | — |
| Entrance presentation | **Open**; the plaza still reads plain and clips the sign | `exterior-124-entrance.png` |
| Android, two-client, frame-time | **Open** | Exterior only: 33 draw calls, 23,836 triangles, 94.8 ms software first frame |

## 9. Commands used

```bash
node scripts/check-meridian.mjs
node scripts/check-meridian-shells.mjs
npm run check:elevators
node scripts/check-interior-design.mjs
npx tsc --noEmit
npm run build
node --test server/test/*.test.mjs
```

## 10. Third pass — the shared lift runtime (10 December 2026)

The lift module is now installed in the Node gateway. A car is a room, not a
button.

| Work | State | Evidence |
| --- | --- | --- |
| Server authority: one system, 250 ms tick, 2 Hz snapshots | Done | `server/realtime.mjs` |
| Protocol: `call`, `enter`, `press`, `door`, `exit`; `elevator_state` / `elevator_result` | Done | `server/test/elevator-runtime.test.mjs` |
| Boarding into the cab shell, arrival exit through the same doors | Done | 5 automated server tests |
| Disconnect or any other shell change while riding | Alights the passenger, including with the doors closed (ghost-seat fix) | `releaseElevator` |
| Guest floor rule, enforced by the gateway | Shared floors (LL, L1, L2, Roof) plus the guest's own suite floor | `handleElevator` |
| Landing panel: Up/Down, live car list, enter only when the car is there with doors open | Done, seen live | `LiftCabView.tsx` |
| Cab view: doors, indicator, passengers, floor buttons, open/close, step out | Done in code | `LiftCabView.tsx` |
| Timer teleport removed from the lift path | Done | `App.tsx` |
| Open-door dwell for a social building | 6 s | `doorTiming` |

### Two-client live result

Two real guests on the running gateway, one shared car:

```
PASS two clients ready
PASS Bank B enter refused on L1
PASS call answered, doors open at L1
PASS A boarded shell=meridian.lift.bank-a-1
PASS B boarded shell=meridian.lift.bank-a-1
PASS both passengers share one car occupancy=2
PASS guest floor 5 refused (shell_forbidden)
PASS B sees A pressed L2 (shared request)
PASS car arrived at L2 doors open (floor=2)
PASS A exited at L2 into meridian.l2.casino-entry
PASS B exited at L2 into meridian.l2.casino-entry
PASS car is empty after both exit
```

### Checks at this pass

- `npx tsc --noEmit` — pass
- `npm run build` — pass
- `node --test server/test/*.test.mjs` — 670/670 pass
- `npm run check:elevators` — 34/34 pass
- `check:meridian`, `check:meridian-shells`, `check:interiors` — pass

### Exterior this pass

- The L2 band was a solid dark box around the amber panel, so it read as a
  black stripe from the plaza; it is now a lit amber ribbon between two reveals.
- The duplicate sign above the canopy was removed; one name band remains.
- Tower soffit, downlights, entrance doors, threshold, planters and display
  piers are in the facade. Day, night and plaza stills are regenerated.

Exterior complexity: 24 meshes, 36 draw calls, 26,202 triangles, 5 textures,
72.6 ms software first frame.

### Still open

- **Android:** no emulator or device is available in this VM. Not run.
- **Cloudflare Durable Object:** the elevator runtime is wired in the Node
  gateway only. The Worker authority still has no lift system.
- **Cab rendering:** the cab is a rendered full-screen interior, not a
  world-space shaft with walkable geometry inside the building.
- **Live UI boarding:** the landing panel was seen with four live cars and it
  answered a call, but the automated click did not land inside the open-door
  window. The server path and both exit paths are proven; the UI click-through
  is not.
- **L3–L9 stills:** the floors were built and gated, but this pass captured no
  fresh stills of them. Older `residential-floor-*.png` stills predate the
  furniture changes.
- **Performance in the real client:** no frame-time sampling was run in the
  game, only the exterior preview first-frame time.

### Defect found in the live UI pass

The capture-mode lobby can report `location: 'lobby'` in the HUD while the
landing panel opens with `floor: 10` (Roof). The panel then waits for a car at
the Roof and the player cannot board the car that answered on L1. The server
protocol is not at fault: the same call/enter sequence passes from two raw
clients. The client must take the landing floor from the player's authoritative
shell/pose, not from a stale `location` closure. This is open.

## 11. Fourth pass — panel floor, Durable Object parity, walkable cab

| Item | State | Evidence |
| --- | --- | --- |
| Landing panel floor taken from the authoritative shell, not a stale `location` | Fixed | `App.tsx` `liftLevel`; live panel header showed **Grand Lobby** |
| Roof presence reported level 9 | Fixed to Roof level 10 | `presenceFloor` |
| Shared lift runtime in the Cloudflare Durable Object | Implemented | `src/cloudflare/realtime.ts`; 2 new Worker tests |
| Edge guest floor rule, door-reopen retry, ghost-seat release, 6 s dwell | Implemented | Worker test `worker-multiplayer` |
| Walkable cab interior (WASD/arrows, drag/tap, door barrier, exit zone) | Implemented | `LiftCabView.tsx`; not browser-verified |
| Durable Object persistence across eviction | **Open** | Cars reset to seed on eviction; in-memory only |

### Tests at this pass

- `npx tsc --noEmit` — pass
- `npm run build` — pass
- `node --test server/test/*.test.mjs` — 672/672 pass (includes 2 new Worker lift tests)
- Worker suites (`worker-multiplayer`, `worker-city`, `worker-doors`) — 19/19 pass
- `npm run check:elevators` — 34/34 pass

### Live client result and exact blocker

The landing panel now opens on **Grand Lobby**. Pressing Up moved a Bank A car
from LL to L1 and opened its doors — confirmed by a second observer client.
The panel in the browser did **not** refresh to "Doors open" during the 20 s
window, so the automated player never got a "Walk into" button. The same
call → enter → ride path passes from raw clients and in the Worker tests.

Therefore the remaining blocker is the browser receive/render path: under the
VM's software WebGL the page runs very slowly, and the panel's snapshot state
did not catch up. This needs profiling in a normal GPU browser, not a protocol
change.

### Still open

- **Live browser boarding:** not completed. Panel call is proven; the panel did
  not show the open doors in time.
- **Android:** no device or emulator in this VM. Not tested, not claimed.
- **Durable Object eviction:** car state is not persisted.
- **L3–L9 fresh stills:** not captured; the `capture-floor` route still lands in
  the guest room in this session type.
- **Client frame time:** not measured; the page is visibly slow under software
  rendering.

## 12. Fifth pass — live panel, floor stills, edge persistence

### Landing panel refresh

The panel is driven by `session.elevatorCars`, and the browser does receive
every 2 Hz snapshot: a dev probe (`window.__liftRx`, dev builds only) counted
39 snapshots and 8 cars in 15 s. A full call was observed end to end in the
panel: press Up, the car answers, opens, shows "Walk into car 1", then closes.
An earlier reading of "the panel never refreshes" was a sampling error: the
automation loop was slower than the 6 s door window under software rendering.

A dev-only probe now records the last snapshot, so any future test can prove
the browser receive path without guessing.

### Floor capture route

`?dev=capture-floor&floor=N` was overridden by the city entry hand-off, which
put every guest session back into its suite. The entry path now skips its
location hand-off for capture routes. Fresh 1440 × 900 stills exist for L3–L9:

`docs/screenshots/floor-l3.png` … `floor-l9.png`, HUD reads "Floor N".

### Durable Object persistence

Lift cars now survive a Durable Object restart:

- storage key `elevator-state`, `{ v: 1, at, cars: [{ id, floor, direction, revision, updatedAt, carCalls, hallCalls }] }`
- written after every lift action and at most every 2 s while a car moves, holds
  riders or has open doors
- restored in `blockConcurrencyWhile`, filtered to the eight registered cabs and
  served floors; doors forced closed, passengers dropped, travel cleared
- a rider whose shell was a cab shell is therefore never resurrected inside a
  closed car; they reconnect at a normal spawn

Worker test: ride to L2, check storage, restart a DO over the same storage, find
the car at L2, empty and closed, and callable. Full suite 673/673.

This is proven against an in-process storage double, not a real Cloudflare
eviction.

### Performance — software rendering

Measured in this VM's preview browser at 1440 × 900, high tier, Floor 9:

| Metric | Result |
| --- | --- |
| Frames in 4 s | 3 |
| Frame rate | **0.8 fps** |
| Median frame gap | **2,883 ms** |
| P95 frame gap | **2,883 ms** |

No GPU is present. The browser falls back to ANGLE/SwiftShader software
rasterization, so each full-floor frame costs about 2.9 s. At this rate the
game is not playable and UI round trips miss the 6 s door window. A GPU-backed
browser measurement is still required; it cannot be run in this VM.

### Android

No device and no emulator are available here. `adb devices` has no target.
Android is **not tested** and is not reported as passed.

### Remaining blockers

- GPU-backed frame-time measurement and a live two-browser ride in a real
  browser. The protocol, panel data and raw clients all pass; the VM's 0.8 fps
  makes an interactive ride impossible here.
- Real Cloudflare eviction test (in-process double only).
- Android device testing.

## 13. Sixth pass — live ride, review, corrected performance finding

### Live browser ride (one real client)

Driven in the preview browser, not a raw socket:

1. Pressure Up called Bank A car 1.
2. The landing panel showed "Walk into car 1"; the click boarded the car.
3. The cab opened with the full button set (LL, L1–L9, Roof, Open/Close, Step out).
4. L2 was pressed; the car travelled and arrived with doors open at L2.
5. `car.passengers` showed the local rider, i.e. one shared car, not a local
   imitation.

Screenshots: `docs/screenshots/live-lift-cab-a.png`, `live-lift-arrival-l2.png`.

**Exit defect found and fixed:** Step out stayed disabled while the doors were
open because it required the walk animation to cross the doorway; at 1.3 fps
that walk takes about 20 s and the 6 s doors close first. Step out is now
enabled whenever the doors are open, and "Walk to the doors" jumps straight to
the threshold. The fix was not re-verified in a browser after reload.

### Two browser clients — blocked by the preview, not the game

The preview host refuses new browser contexts ("This preview is private"), and
every tab in the one authorised context shares one `localStorage`, so a second
guest cannot hold its own token. One browser rider plus one raw guest on the
same car was proven earlier (12/12). A true two-browser test needs two
authenticated preview sessions, which this environment cannot issue.

### Performance — the earlier "no GPU" claim was wrong

The WebGL renderer string is:

`ANGLE (AMD, AMD Radeon RX 580 2048SP (0x00006FDF) Direct3D11 vs_5_0 ps_5_0, D3D11)`

So the browser is GPU-backed and the cost is in the client, not in software
rasterization. Measured with requestAnimationFrame gap sampling:

| Viewport | Quality | Result | Median gap |
| --- | --- | --- | --- |
| 1440 × 900 | high | 0.8 fps | 2,883 ms |
| 900 × 560 | low | 1.3 fps | 1,300 ms |

A smaller viewport and the lowest quality barely help, so fill rate is not the
limit. The frame budget is consumed on the CPU: React re-renders, per-frame
scene traversal and the presence/minimap work are the likely causes and need a
profile in a normal browser. This is now the top defect.

### Visual review, LL to Roof

Fresh 1440/506 px stills this pass: `ll-marketplace.png`, `l1-atrium.png`,
`l2-nightclub.png`, `roof-terrace.png`, `exterior-124-day.png`,
`exterior-124-night.png`, plus `floor-l3` … `floor-l9`.

Findings:

- **LL Marketplace:** large empty floor plates; stalls read as blank white
  boxes with shelves and no goods, awnings or counters. Not finished.
- **L1 Atrium:** reads as a lobby. Lift Bank A sign, desk, seating and planting
  are present. Some wall bays are bare.
- **L2 Entertainment:** the largest gap. A wide empty floor, scattered sofas, a
  grey slab wall with a service counter and a small bar shelf. The nightclub and
  casino frontage are not furnished as rooms.
- **Roof:** a mostly empty deck with one canopy, a service block and a single
  out-of-place palm leaf prop in front of the camera. No pool, bar or lounge
  seating is visible despite the room name. Not finished.
- **Exterior:** the amber L2 ribbon now reads correctly and the duplicate sign
  is gone. The entrance canopy still reads as a thin floating slab and the
  podium-to-plaza edge is visually thin.

These are real content gaps, not capture artefacts. They were not fixed in this
pass.

### Capture route

`shot=marketplace` was still forced back to the suite: the capture re-apply
effect did not list it, and the guest-room hand-off ignored the interior flag.
Both are fixed; the LL still now shows "Meridian Marketplace".

### Blockers

- **Two browser clients:** preview privacy plus shared storage.
- **GPU/client frame time:** 0.8–1.3 fps on a real GPU; needs a client profile.
- **Deployed Durable Object eviction:** `wrangler dev` starts and `/api/health`
  answers, but `POST /api/guest/session` returns
  `503 DATABASE_URL is not configured`, so no authenticated socket exists and no
  lift state is written. Needs a dev database URL and session secret.
- **Android:** no device and no emulator.
- **LL, L2 and Roof furnishing:** unfinished, see above.

## 14. Seventh pass — interiors, roof, canopy, renderer profile

### Renderer profile (measured, not assumed)

Same page, same camera, 3 s samples with `requestAnimationFrame` gap timing,
plus `PerformanceObserver('longtask')`:

| Condition | FPS | Median frame gap | Max gap |
| --- | --- | --- | --- |
| Canvas visible | **1.0** | **1,783 ms** | 2,100 ms |
| Canvas hidden (`visibility:hidden`) | **12.7** | **67 ms** | 250 ms |

29 long tasks in 6 s; the first two were 1,760 ms and 2,017 ms, the rest
50–110 ms. Hiding the canvas gives a 12.7× gain, so the dominant cost is the
WebGL draw path (scene submission and shading), not React alone. Even with the
canvas hidden the page only reaches 15 fps, so there is also about 60 ms of CPU
work per frame. Resolution is not the cause: 900 × 560 at low quality was
1.3 fps.

### Interiors

- **LL Marketplace:** the market theme had no fit-out case at all. Added
  `furnishMarket`: counter, lit canopy, hanging sign, price board, crates and
  instanced produce per stall, plus a browse anchor and blockers. The central
  promenade still reads sparse in the capture (`ll-market-hall.png`); the stalls
  sit in the market rooms, not on the promenade.
- **L2 Nightclub:** added DJ booth with monitors and neon fascia, six moving
  heads with beams, ceiling baffles, glass rack, taps, cocktail board, acoustic
  wall panels and a VIP rope rail. Not visually inspected after the change.
- **L1 Atrium:** planters at the lane ends and a framed mural on short halls.
- **Roof:** the pool, 24 loungers, parasols, cabanas, bars, lounges and garden
  already existed; the earlier "empty deck" shot was aimed at the lift court.
  Removed the stray palm from the arrival sightline, added a pergola with
  festoon lights, canopy fascia and downlights, outdoor showers and a towel
  cart. Verified: `roof-pool-deck.png`, `roof-arrival-pergola.png`.
- **Exterior canopy:** six bronze columns, 1.15 m fascia, limestone apron and
  threshold, wider sign band. Not re-captured after the change.

### Checks

`tsc`, build, 673/673 tests, `check:interiors`, `check:meridian`,
`check:elevators` all pass.

### Still open

- **Exit after reload:** not completed. The preview browser stopped answering
  CDP after the profiling run (10 s connect timeout), so the ride could not be
  repeated.
- **Two browser clients:** preview privacy plus one shared localStorage token.
- **Cloudflare persistence test:** `wrangler dev` runs but guest login needs
  `DATABASE_URL`; no authenticated socket, so no lift state is written.
- **Android:** no device or emulator.
- **Promenade and theatre:** the LL promenade is still sparse and the theatre
  was not re-fitted this pass.
- **Visual inspection:** the new market stalls, club props and canopy are not
  inspected in a browser.

## 15. Eighth pass — promenade, theatre, renderer budget

### Visuals

- **LL promenade:** kiosks now line both shop lines with counters, awnings,
  signs, price boards and produce; seating islands, planters, a directory totem
  and festoon lights fill the lane. Verified in `ll-promenade.png`: the street
  reads as a market, not an empty plate.
- **L2 Theatre:** proscenium towers, valance, lectern, four tiered seat rows with
  a centre aisle, control booth and exit signs added to the existing stage.
- **L2 Nightclub:** DJ booth, moving heads, baffles, bar detail and VIP rail.
  The dance-floor capture (`l2-nightclub-room.png`) still reads sparse from the
  centre; the bar and booth sit outside that frame.
- **Exterior canopy:** six columns, deep fascia, apron and threshold. Not
  re-captured.

### Renderer work

Added a dev probe (`window.__renderStats`, `window.__tickStats`) and a
`?fx=off` diagnostic switch. Findings at 1280 × 800, high tier:

| Measure | Value |
| --- | --- |
| Draw calls | 310 |
| Triangles | 100,570 |
| Visible lights | 16 of 153 |
| Transparent objects | 3,055 |
| Render submission (`renderMs`) | 16–18 ms |
| Tick work (shell, media, lights, portals) | ~5 ms |
| Measured frame rate | 1.3 fps |
| Same scene, `fx=off` | 2.7 fps |
| Raw WebGL clear, same browser | 60.8 fps |

Two real fixes landed:

1. **City world no longer updates indoors.** The frame loop ran
   `mainWorld.updateWorld` for every non-special location, including the
   casino, marketplace and suites. It now runs only when the player is outdoors.
2. **Light budget.** Only the 12 nearest point lights (8 medium, 6 low) stay
   visible; the rest return as the camera moves. Visible lights dropped from 153
   to 16.

The remaining gap is not JS or draw submission: render submission is 16 ms and
the whole tick is about 23 ms, which is 40 fps of CPU work. The browser still
presents a frame every ~750 ms, and a raw WebGL clear in the same tab reaches
60 fps. That points at GPU execution or the preview compositor for this canvas,
not at the scene graph. It cannot be settled without a normal desktop browser.

### Still blocked

- **Exit after reload:** not re-run; the preview tab was needed for profiling.
- **Two browser clients:** preview privacy and one shared token.
- **Cloudflare persistence:** guest login needs `DATABASE_URL`.
- **Android:** no device or emulator.
- **Nightclub framing:** the centre view still looks sparse.

## 16. Ninth pass — two browser clients, canopy, club, present delay

### Two independent browser clients — passed

Guest storage now follows `?slot=a|b` (sessionStorage per tab), so one browser
runs two independent guests without a second profile. Test on the running
gateway, both tabs loaded fresh (this is also the post-reload exit test):

```
PASS tab a live, lift panel open (75 elevator snaps)
PASS tab b live, lift panel open (30 elevator snaps)
PASS a pressed Up, a boarded
PASS b boarded the same car
PASS shared occupancy = 2 in both tabs (lift-bank-a-1)
PASS a pressed L2
PASS a exited into Entertainment Floor 2
PASS b exited into Entertainment Floor 2
PASS both cabs closed and car empty (pax 0)
```

Evidence: both tabs reported `pax: 2` while in the car, and the post-exit HUD
read "Entertainment Floor 2" in both.

### Exterior canopy — captured

`docs/screenshots/exterior-canopy.png`: the entrance now has six visible
columns, a deep fascia, a supported porch, paving and a single sign. It reads as
part of the podium, not a floating plate.

### Nightclub centre — improved

`docs/screenshots/l2-nightclub-room.png`: the bar with lit back-shelf sits in
the right of the centre view, the DJ booth on the stage centre line, and four
light beams cross the floor. The wall above the booth is still dark; the neon
logo sits higher than this camera.

### The 750 ms presentation delay — measured, not explained

Chrome DevTools Protocol metrics over a 5 s window on the live scene:

| Metric | Value |
| --- | --- |
| TaskDuration (main thread busy) | 5.048 s |
| ScriptDuration (JS execution) | 0.142 s |
| LayoutDuration | 0 s |
| RecalcStyleDuration | 0 s |

The main thread is 100% busy while almost no JavaScript runs and no layout
happens. That is GPU submission or present blocking, not app logic. Reducing
the scene to 113 draw calls, 9,534 triangles, 10 lights, no shadows and no post
effects still gave 2.67 fps, so scene complexity is not the cause. Hiding the
canvas gave 12.7 fps and a raw WebGL clear in the same tab gave 60.8 fps.

Conclusion: the preview browser's present path for this canvas is the limit. It
is not proven on a normal desktop browser, and performance is **not** declared
acceptable.

### Blocked

- **Cloudflare persistence:** guest login still needs `DATABASE_URL`; no Neon
  project is provisioned for this branch.
- **Android:** no device or emulator in the workspace.

## 17. Tenth pass — club wall fixed, final regression

### Nightclub back wall — fixed and verified

Two real defects were found in the booth block:

1. The detail group `d` was built but never added to the scene, so the monitors,
   neon fascia and back-wall composition never rendered.
2. The old flat screen panel sat in front of the new wall, and the new panels
   were placed 1.5–2 m behind the booth, inside the shell wall.

Fixed by attaching the group, removing the flat screen panel and moving the
composition to z = −0.87 … −1.05, inside the room. The capture
`docs/screenshots/l2-nightclub-room.png` now shows a lit violet wall, 18 pink
and cyan slats and a large "MERIDIAN / NIGHTCLUB" sign above the booth.

### GPU/present investigation — measured, cause not isolated

Chrome DevTools Protocol `Tracing` is not exposed by this preview browser
(`Tracing.start` is not a method), so a full timeline could not be captured.
What was measured instead:

- Main thread busy 5.048 s in a 5 s window; JavaScript 0.142 s; layout 0 s.
- Frame rate unchanged when pixel ratio was lowered live from 1.25 to 0.35.
- Frame rate unchanged with `renderer.shadowMap.enabled = false` at runtime.
- Frame rate unchanged at 113 draw calls / 9.5k triangles / 10 lights.
- Canvas 510 × 1072 CSS 408 × 858; no CSS filter, blend or transform on it or
  its ancestors; one WebGL canvas only.
- Hiding the canvas: 12.7 fps. Raw WebGL clear in the same tab: 60.8 fps.

The blocking time is native GL/present work, not JavaScript, layout or scene
complexity. It cannot be attributed further without a desktop Chrome trace
(`chrome://tracing` or `Tracing.start`), which this environment does not expose.
Performance is **not** declared acceptable.

### Cloudflare persistence — blocked, exact requirement

`wrangler dev --local` starts and `/api/health` returns 200, but
`POST /api/guest/session` returns `503 DATABASE_URL is not configured`. The
Durable Object only accepts a socket after a guest token is verified against
`ll_guest_sessions`, so no lift state can be written or restored.

To finish: a Postgres URL reachable from the Worker (Neon branch or test
database), the schema applied, and `LOFTLIFE_SESSION_SECRET` set in `.dev.vars`.
No credentials or provisioning access are available in this workspace.

### Android — blocked

No device and no emulator. `adb devices` has no target. Not tested, not claimed.

### Final regression

`tsc`, build, 673/673 server tests, `check:interiors`, `check:meridian`,
`check:elevators`, `check:meridian-shells` all pass.

## 18. Final technical pass

### Presentation bottleneck — traced attempt, adaptive fix, honest limit

Chrome tracing is not available in this environment. Both the page session and
the browser-level session reject `Tracing.start` ("wasn't found"), so no
timeline could be captured. A desktop Chrome trace is still required to name the
native call that blocks.

What was ruled out, with numbers:

| Change | Frame rate |
| --- | --- |
| Baseline, tier high | 1.0–1.6 fps |
| Pixel ratio 1.25 → 0.35 | no change |
| `shadowMap.enabled = false` | no change |
| 113 draw calls, 50k triangles, 16 lights | no change |
| Canvas hidden | 12.7 fps |
| Raw WebGL clear in the same tab | 60.8 fps |
| Main thread busy / JS / layout in 5 s | 5.048 s / 0.142 s / 0 s |

The block is native GL or present work. It is not JavaScript, layout, draw
count, resolution or shadow cost.

**Fix shipped: adaptive quality.** `RoomViewport` samples the last 24 frame
times. If the median exceeds 45 ms, it drops the post chain, shadows and extra
pixel ratio once, and keeps them off. Hardware that keeps up is unchanged.

Measured in this environment, same page, same view:

- Before: 1.00 fps, shadows on, post chain on, pixel ratio 1.25.
- After: 2.33 fps, shadows off, post chain off, pixel ratio 1.0.

That is a 2.3× improvement and it removes the worst stalls, but it is **not**
playable here. The remaining cost is the native present path of this preview
browser, which no scene change can fix. Performance is not declared acceptable.

### Cloudflare test database — prepared, still blocked

`docs/CLOUDFLARE-TEST-DB.md` now holds the exact requirements: the two secrets,
the migration command, the seed command, the `wrangler dev --persist-to`
command, the restart test steps and the expected result. No credentials exist in
this workspace and none were invented. The logic is covered by
`worker-multiplayer.test.mjs` against an in-process storage double; a real
workerd eviction remains untested.

### Android — documented, unverified

`docs/ANDROID-TESTING.md` holds the device requirement and the test script. No
device or emulator is present, so Android stays unverified.

### Regression

`tsc`, build, 673/673 server tests, `check:interiors`, `check:meridian`,
`check:elevators`, `check:meridian-shells` all pass.
