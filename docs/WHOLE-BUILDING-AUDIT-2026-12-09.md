# Whole-building shell audit — 9 December 2026

**Scope:** the whole-building brief: every independently enterable space as its own room, entry and
exit through the door you used, one huge open L1 and L2, a rectangular public hallway on each
residential floor, and lifts as shared rooms.

**Method:** read-only audit of the repository, the master plan, the shell registry, the two realtime
authorities, the client scene pipeline, the lift UI, the economy and the vitals model. Commands were
run in this workspace. **No browser, device, screenshot or two-client session was run.** Nothing was
deployed, merged to `main` or changed in the live build.

> **Missing inputs.** The QA PDF and the Meridian blueprint were **not attached** to this chat, so
> this audit compares the brief's named spaces against `shared/resort-architecture.mjs`, which the
> project treats as the master plan. If the blueprint names spaces that are not in that module, they
> are missing from the building as built, not only from this report.

---

## 0. Baseline

| Fact | Value | Source |
| --- | --- | --- |
| Stack | React 19 + TypeScript + Three.js + Vite; Node/Express + SQLite (`node:sqlite`); Cloudflare Worker + Durable Object | `package.json`, `README.md` |
| Source size (counted files) | 83,179 lines across `src`, `shared`, `server`, `src/net`, `src/game`, `src/components` | `wc -l` |
| Real-time authorities | **two** implementations of one protocol: `server/realtime.mjs` (1,694 lines) and `src/cloudflare/realtime.ts` | both files |
| Shells | **483** (B1 50, L1 53, L2 29, L3–L8 55 each, L9 21) | `shellSummary()` |
| Suites | 281, owner-only shells | `shared/hotel-layout.mjs`, registry |
| Lift banks in the plan | **6**, 10 cars by the configuration below | `shared/resort-architecture.mjs:97` |
| Test suite | `node --test server/test/*.test.mjs`; shell coverage is 17 tests plus realtime tests | `server/test/meridian-shells.test.mjs`, `meridian-multiplayer.test.mjs` |
| This turn's new checks | `npm run check:elevators` — 34 elevator tests, **all pass** | §9 |
| Full suite / typecheck / build | **not run in this session** | — |

The last project audit (`docs/AUDIT-2026-12-07.md`) is still accurate on the structural findings used
below. Two of its statements are now stale: the economy **is** Yuanzi + Tongbao (§9 below), and the
shell layer and room-shell visual isolation have since landed.

---

## 1. Repository and architecture

```
server/       Express API + WebSocket gateway + SQLite; owns presence, doors, economy, worlds
src/          React client; App.tsx and RoomViewport.tsx are the two god-modules (4.5k and 7.8k lines)
src/game/resort/   Meridian 3D interiors, shell geometry units, isolation manager
src/cloudflare/    Worker + Durable Object reimplementation of the same realtime protocol
shared/       pure rules used by both sides: plan, shells, presence, doors, stairs, economy rules
scripts/      gates: check-meridian-shells, check-meridian, check-hotel-airport, …
docs/         51+ documents, several describing different states of the building
```

The correct pattern already exists: **one plan module, one shell registry, pure shared rules, server
authority, client projection**. The problem is not architecture. It is that the building model in the
brief (one open lobby, rectangular hallway floors, lifts as rooms) is not the building model in the
plan (a long spine of galleries, edge lift banks, a lift panel that teleports).

---

## 2. The existing room-shell system (how suites work)

This is the system the whole building must extend. It is real and tested.

| Layer | File | What it does |
| --- | --- | --- |
| Registry | `shared/meridian-shells.mjs` | 483 shells derived from the plan: id, name, category, capacity, access, exits, scripts, interactions, design key |
| Presence | `shared/presence.mjs` `isSameScene()` | two players are co-present only when they report the same shell; visibility, local chat, voice and seat occupancy all use it |
| Authority | `server/realtime.mjs:768-831` `applyShell()` | validates access and capacity, commits the shell, sends `shell_state`, broadcasts `shell` |
| Authority (edge) | `src/cloudflare/realtime.ts` | same rules on the Durable Object |
| Client | `src/App.tsx:1116-1140` | resolves the shell from the live pose every 100 ms and publishes it with the pose |
| Geometry | `src/game/resort/shellGeometry.ts:283` `isolate()` | shows one room's group and hides sibling rooms and shared concourse geometry |
| Gate | `scripts/check-meridian-shells.mjs` | plan + registry + design validation, writes `docs/meridian-shells.json` |
| Tests | `server/test/meridian-shells.test.mjs`, `meridian-multiplayer.test.mjs` | 17 registry tests + real WebSocket transition, capacity, access, cleanup tests |

**What a suite already gets:** its own id (`meridian.l4.suite-402`), capacity (8), access (`owner`),
occupancy, an exit to its gallery, a script set, a design record and visual isolation. A doorbell grant
is the only way in, and it dies with the visitor's connection.

**What is missing for the whole building:** doors do not initiate the transition (the pose does), no
entry door is remembered, lifts are not shells, and there is no per-floor public room as the brief
defines it.

---

## 3. Integration points

| Need | Existing hook | Status |
| --- | --- | --- |
| Shell identity, capacity, access, exits | `shared/meridian-shells.mjs` | Reuse as-is |
| Presence fence | `isSameScene()` | Reuse as-is |
| Transition and refusal | `applyShell()` + `resolveShellEntry()` | Reuse; add entry-door field |
| Client scene resolution | `App.tsx` pose effect | Reuse; must be driven by door tap, not only pose |
| Room loading | `shellGeometry.isolate()` / `setFocus()` | Reuse |
| Doors | `shared/doors.mjs`, `shared/door-interaction.mjs` | Reuse state machine; add shell target + entry door |
| Lifts | `src/components/ElevatorPanelModal.tsx` | **Replace.** It is a client-side `setTimeout` teleport (lines 85-99) with no server state, no shared cab, no capacity, no queue |
| Stairs | `shared/stairs.mjs` | Conflicts with the brief: stairs exist on every residential floor |
| Lift geometry | `CORES` in the plan | Exists and aligns through levels; the client still places banks from a literal table (audit M8) |
| Lift shells | *none* | New: `scripts/elevators/shells/` |
| Presence payload | `src/net/realtime.ts` pose | Needs `entryDoor`, lift shell level |
| Occupancy API | `/api/presence` `shells` | Reuse for lift occupancy |

---

## 4. Current player transitions (building ↔ shells)

The client uses a small enum of **separate scenes with their own coordinate spaces**: `lobby`,
`casino`, `marketplace`, `hallway`, `room`, `resident_room`, `rooftop`, `world`, `airport`, plus seven
legacy amenity scenes. A scene change rebuilds the interior; the shell is then resolved from the pose.

1. Tap a lobby door (`lobby:casino`, `lobby:food-court`, …) → `doorTransitionTarget()` returns a new
   `location` → the app swaps scene and spawns at that scene's fixed point.
2. Tap a suite door → the app swaps to the legacy 14 × 14 suite and spawns at the suite's fixed entry
   point. The suite shell (`meridian.lN.suite-NNN`) is then derived from the room number.
3. Walk inside a scene → every 100 ms the client resolves `shellAt(level, x, z)` and, when it changes,
   publishes `{ t: 'shell' }`. This is how a shop, a corridor and a cabana are entered today: **by
   walking into their rectangle**, not by tapping their door.
4. Exit is the same in reverse. **No code stores which door or connection the player used.**

**Consequence:** the brief's §2 (spawn just inside / just outside *that* door) is not met anywhere,
including suites. Every scene has its own default spawn. The multi-door case does not exist yet.

---

## 5. Existing multiplayer sync

- One logical instance, `city:main`, 64 players, one `members` map. No server per room.
- 10 Hz pose stream; server clamps speed and drops a client after 12 impossible moves.
- Presence carries `location`, `floor`, `room`, `zone` and now `shell`; `isSameScene()` fences
  visibility, chat and voice.
- Shell occupancy is a projection of `members`, de-duplicated by account; `/api/presence` publishes
  occupied shells.
- Access and capacity are enforced on transition; a refusal leaves the player in the previous shell.
- Doors, seats, transit and media are server-authoritative.

This is sufficient for per-shell visibility. It is **not** sufficient for a lift: there is no shared
car state, no queue, no capacity on a moving room and no way for two passengers to see the same
doors.

---

## 6. Reuse decisions (what must not be rebuilt)

1. **One registry.** Lift shells join `meridian-shells.mjs`; no second location system.
2. **One presence rule.** `isSameScene()` stays the only fence.
3. **One instance and one player list.** No per-room server, no second passenger registry; the lift
   module keeps a projection only.
4. **One authority.** Node and the Durable Object call the same shared functions.
5. **One plan.** `resort-architecture.mjs` stays the source of rectangles, cores and heights.
6. **Keep** doors, interactions, economy, HUD, catalogue, transit and the 483-room registry.

---

## 7. Requirement status, §1–§10

Statuses are literal. **Met** = implemented and covered by a check I read or ran. **Partial** = some
of it exists. **Not built** = no implementation. **Not verified** = may exist, but I did not see it
work.

| § | Requirement | Status | Evidence / gap |
| --- | --- | --- | --- |
| 1 | Every enterable space is one shell with id, capacity, presence, permissions, persistence, exits, lifecycle | **Mostly met for rooms; not for lifts** | 483 shells, access modes, capacities, occupancy, exits, design. Lifts are not shells (this turn's module adds them). Lifecycle exists as data but no load/unload state per shell. |
| 1 | Entry by tapping a door, a real network-location transition, doors closed by default | **Partial** | Suite and lobby doors change scene; the shell is then pose-derived. Shops/venues have no door-tap transition. Doors default closed in the door domain, but shell entry does not require a door at all. |
| 1 | Independent visibility per shell | **Met** | `isSameScene()` + shell in presence, voice and seats; verified by registry and realtime tests. |
| 1 | Reuse existing multiplayer infra | **Met** | `applyShell`, one instance, one members map. |
| 2 | Spawn just inside the entered door; leave to just outside the same door; multi-door memory | **Not built** | No entry-door field in the protocol, the presence record or the client. Scenes spawn at fixed points. The lift module now derives inside/outside points and reuses them, but nothing else does. |
| 3 | L1 is one huge open room sized for its simultaneous population; doors in walls; open lobby contents | **Partial** | L1 is **11 circulation shells and 42 rooms**, not one shell: arrival porch and hall, atrium, lift lobby, retail hall and cross, dining hall and cross, rear concourse, back of house, spa lobby. Configured capacities are 120 arrival, 90 atrium, 70 retail, 70 dining, 140 assembly; no stated whole-L1 population. Enclosed rooms are shells; the open room is fragmented. |
| 3 | Grand stairs walkable to L2, no stairs to B1 | **Partial** | Stairs and two escalators exist as landing-to-landing transitions (`shared/stairs.mjs`), not as a walkable flight. B1 is reached by escalator only, which matches the brief. |
| 4 | L2 is one huge open room; venues behind doors; slight stairs to theatre | **Partial** | L2 is 5 circulation shells and 24 rooms (29 shells). Casino, nightclub, music venue, arcade and arenas are shells. There is **no theatre space at all**, so the slight stairs have no destination. |
| 4A | One rectangular hallway loop per floor, central public room, lifts in the centre, no stairs | **Not built; plan contradicts it** | The residential plate is a 176 × 8.4 m spine plus an 8.4 × 43 m rear gallery, not a loop. Lift banks sit at the west, east and rear edges, not the centre. A stairwell exists on every residential floor (`gallery-N-stairs`, `STAIR_POINTS.hallway`). The floor's circulation is five separate shells (spine, rear gallery, three lift lobbies), not one floor shell. |
| 5 | Lifts as shared shells, doors in walls, call outside with Up/Down, choose inside, shared queue, server-authoritative, realistic movement | **Not built in the product; module delivered this turn** | `ElevatorPanelModal.tsx` teleports after 850 ms on the client; no cab, no capacity, no queue, no server state. Decorative on B1/L2 (audit C1). `scripts/elevators/` now provides the shell, movement, doors, capacity, routing and authority with 34 passing tests. **Not wired in.** |
| 6 | One master building; ten levels; 281 suites; long irregular footprint; named venues incl. Convention Centre A/B/C, 4 breakouts, 2 boardrooms, ballroom, chapel, cinema, bowling, karaoke, esports, gym, cowork, theatre 600 | **Partial** | Ten levels and 281 suites are real. The exterior is still 112.2 × 23.4 m against a 212 × 144 m plan (audit M1). **Missing as named spaces:** Convention Centre and its hall/breakouts/boardrooms, ballroom, chapel, cinema, bowling, karaoke, esports, cowork, theatre. Present: gaming hall, nightclub, DJ stage, live music, arcade, competition arena, game lounge, spa, fitness studio, reading library, food hall, pool, cabanas. |
| 6 | Suites furnished by default, customisable | **Partial** | The suite is built furnished by `roomBuilder`/`starter`; it is not the canonical plan suite (audit M3). |
| 7 | Every inventory name exists as named, or an explicit technical reason | **Mostly met, with renames** | L1 "Gift Shop" is "Gift Atelier"; L2 "Social Bar" is "Nightlife Bar"; L9 "Pool Arrival" is "Lift & Stair Arrival"; "Private Social Lounge" is absent; casino "Private Gaming Salons" are "Private Salon 1/2". B1, L3–L8 amenities and L9 cabanas are complete. Renames are silent, which the brief forbids. |
| 8 | Nothing floats, finished detail, doors in right places, every viewport incl. ~360 px | **Not verified** | No browser or device pass. Doors are generated from geometry, which is good, but placement defects are unproven either way. |
| 8A | Iso: no ceiling, nothing hanging, nothing on a removed wall; third-person keeps the ceiling | **Not verified** | Shell isolation exists (`shellGeometry.isolate()`), and a cutaway exists in the interior builder, but I did not render an iso view of any shell. No screenshots exist for this rule. |
| 9 | Yuanzi + Tongbao, no invented rates | **Met** | `shared/finance.mjs`, `server/economy.mjs`: two independent balances, no conversion, MARKS retired. |
| 9 | No local save of rooms/clothes (M3) | **Not verified** | The client keeps offline preferences in `localStorage`; I found no guest room or clothing persistence, but no guest session was run. |
| 9 | Food and drink only from building shops, held in inventory, consumed to restore vitals (D9) | **Not built as specified** | Vitals are restored by dining anchors (`shared/player-vitals.mjs:177-180`, `servedVitals(state, kind)`), not by items held in inventory. There is no purchase → carry → consume loop. |
| 10 | Per-shell and per-lift tests, screenshots, desktop + ~360 px, disconnect cleanup | **Partial** | Registry tests, realtime transition tests and 34 new lift tests exist. No screenshots, no 360 px pass, no two-device run, no per-shell entry/exit test because entry/exit does not exist yet. |

---

## 8. Blockers, in order

1. **Entry doors do not exist as a concept.** Until the protocol carries `{ fromShell, doorId }` and
   the authority stores it per connection, §2 cannot be built for any space, including suites.
2. **The hallway model contradicts the plan.** A rectangle loop with centre lifts means changing
   `resort-architecture.mjs` plates and core positions, then every map, drawing, suite allocation and
   geometry that reads it. This is a plan decision, not a patch.
3. **L1/L2 openness is a plan decision.** Making each level one huge room means merging five
   circulation spaces into one shell and keeping the enclosed venues as rooms off it. That changes
   capacities, exits, the map and the shell gate.
4. **Lifts need the registry to accept vertical shells** (id tag, `level: null`) and the authority to
   run one simulation. The module is ready; the wiring is not done.
5. **Named venues that do not exist** (Convention Centre and its subdivisions, theatre, cinema,
   bowling, karaoke, esports, cowork, ballroom, chapel) cannot be shells until they are spaces in the
   plan. The brief also forbids silently merging or dropping them.
6. **The exterior does not match the plan** (audit M1), so any shell only holds while the player is
   inside the interior.

---

## 9. What this turn delivered

**Audit only for §1–§10, plus the first lift deliverable the brief asks for.**

The lift module is in `scripts/elevators/`:

| Part | File | Evidence |
| --- | --- | --- |
| Car state and level model | `core/index.mjs` | validated in tests |
| Ten shells from six plan cores | `shells/meridian.mjs`, `shells/index.mjs` | 6 banks, 10 cars, 10 shells, unique ids, exits on every served level, staff-only service lift |
| Door machine | `doors/index.mjs` | four phases, dwell, large-tick parity |
| Travel | `movement/index.mjs` | real distances from plan heights; trapezoidal profile |
| Capacity | `capacity/index.mjs` | limit and duplicate-account refusals |
| Routing | `routing/index.mjs` | collective queue, one car per hall call, full car skipped |
| Authority | `multiplayer/index.mjs` | call, enter, press, exit, step, snapshot, view |
| Landing panel | `call-panels/index.mjs` | Up/Down only, no destinations, transient |
| Inside panel | `floor-panels/index.mjs` | per-player, illuminated shared queue, door controls |
| Hardware | `interface/index.mjs` | LoftLife palette, 44 mm buttons, plate sizes, wording |
| Tests | `tests/elevator-system.test.mjs` | 34 tests |

Run:

```bash
npm run check:elevators
```

Result in this workspace: **34 tests, 34 pass, 0 fail** (`npm run check:elevators`). The existing room
registry is untouched: `node scripts/check-meridian-shells.mjs` still reports 483 shells and no
problems.

### What the lift module does not do

- It is **not installed** in the registry, the gateway, the Durable Object or the renderer.
- No cab geometry, doors, call plate or floor plate is built.
- There is no live shell transition into a lift.
- No two-client, browser or device test was run.
- Feel, sound, lighting and iso behaviour are unverified.

---

## 10. Exact integration changes for lifts (not applied)

1. **`shared/meridian-shells.mjs`**
   - accept `meridian.lift.<bank>-<unit>` in `SHELL_ID_RE`;
   - allow `level: null` + `levels: number[]` + `vertical: true`;
   - skip vertical shells in `coveredByPlates` and `shellAt`;
   - include lift shells in `shellsConnected`/`routeBetween` through their exits;
   - extend `SHELL_CATEGORIES` with `elevator`, or keep `circulation` and use `role: 'elevator'`.
   Update the 483 count and the gate output in `docs/MERIDIAN-SHELLS.md` and
   `server/test/meridian-shells.test.mjs:87`.
2. **`server/realtime.mjs` and `src/cloudflare/realtime.ts`**
   - one `createElevatorSystem` per instance, ticked in the existing loop;
   - `applyShell` accepts the lift shell id and stores `player.shell`;
   - broadcast `elevator_state` (the snapshot) inside the lift shell only;
   - on entry, spawn the player at `insideSpawn`; on exit, at `spawns[floor]`.
3. **`src/net/realtime.ts` / `src/session.tsx`** — a typed `elevator` message family and the panel
   models; the current timer in `ElevatorPanelModal.tsx` is deleted.
4. **`src/App.tsx`** — the transition carries `{ fromShell, doorId }`; entry and exit use the stored
   door, not the scene default.
5. **`src/game/resort/resortBuilding.ts`** — lift banks are placed from `CORES` (not a literal table)
   and doors are meshes on the bank wall.
6. **Docs** — `docs/MERIDIAN-SHELLS.md` gains a lift section; `docs/ROADMAP.md` gains the wiring step.

---

## 11. Limits of this audit

- No browser, GPU, touch device or second client. Nothing about rendered quality, iso culling,
  contrast, 360 px layout or lift feel is verified.
- The full test suite, `tsc` and `vite build` were not run here; only the elevator tests and the
  Meridian shell gate were.
- Space names were compared to `shared/resort-architecture.mjs`. The blueprint and QA PDF were not
  provided.
- The definition of "open" for L1/L2 was read from data (shell rectangles and categories), not from
  geometry: I did not confirm whether walls exist between the five L1 circulation rectangles.
- Local-save behaviour (M3) was read, not exercised.

---

## 12. Files added by this turn

| File | Purpose |
| --- | --- |
| `scripts/elevators/README.md` | system overview, rules, Meridian configuration, integration list |
| `scripts/elevators/{core,shells,doors,movement,capacity,routing,multiplayer,call-panels,floor-panels,interface}/index.mjs` | the module |
| `scripts/elevators/{core,shells,doors,movement,capacity,routing,multiplayer,call-panels,floor-panels,interface,tests}/README.md` | per-module documentation |
| `scripts/elevators/shells/meridian.mjs` | six Meridian banks, ten cars, ten shells |
| `scripts/elevators/tests/elevator-system.test.mjs` | 34 acceptance tests |
| `docs/WHOLE-BUILDING-AUDIT-2026-12-09.md` | this report |
| `package.json` | `check:elevators` script |

No existing system was modified. No commit, merge, deploy or live test.
