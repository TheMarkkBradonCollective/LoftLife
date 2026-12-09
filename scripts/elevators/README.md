# LoftLife lifts

A lift is a **room with doors**, not a button that teleports a player.

This folder is the modular lift system. It gives one car its own shell (its own
networked location, capacity, occupancy, presence and lifecycle), a real door
state machine, real travel between landings, a shared stop queue, and one
server-authoritative snapshot that every passenger sees.

Nothing here is deployed and nothing is wired into the live client yet. The
modules are plain ESM with no dependencies on React, Three.js, Node or the
database, so the existing gateway, the Durable Object and a future Unity client
can all call the same functions.

## The parts

| Folder | Owns | Test |
| --- | --- | --- |
| [`core/`](core/README.md) | car identity, served levels, elevations, car state | level validation, capacity clamp |
| [`shells/`](shells/README.md) | shell ids and records, door-facing geometry, spawn points | 10 Meridian shells, exits, spawns |
| [`doors/`](doors/README.md) | the four-phase door machine | phases, dwell, large tick |
| [`movement/`](movement/README.md) | trapezoidal travel over real distances | duration, indicator, no travel with doors open |
| [`capacity/`](capacity/README.md) | passenger registry, boarding rules | limit, duplicate account |
| [`routing/`](routing/README.md) | collective stop queue and bank dispatch | direction, order, one car per call |
| [`multiplayer/`](multiplayer/README.md) | the authority: events in, snapshots out | rides, refusals, shared state |
| [`call-panels/`](call-panels/README.md) | landing panel: UP or DOWN only | two buttons, no destinations |
| [`floor-panels/`](floor-panels/README.md) | inside panel: destination and door controls | illumination, per-player view |
| [`interface/`](interface/README.md) | branded hardware and wording | palette, sizes, transient panels |
| [`tests/`](tests/README.md) | acceptance tests | `npm run check:elevators` |

## The rules the code enforces

- **Doors closed by default.** A car rests at a landing with `door: 'closed'`.
- **Doors open only when the car is physically there.** `canEnterShell` refuses
  an absent car (`elevator_absent`) or closed doors (`doors_closed`).
- **Outside: call only.** The landing panel has two buttons. It has no
  destination list; the panel view returns `destinations: null`.
- **Inside: choose a floor.** The request joins one shared queue and lights the
  button for every passenger.
- **Same state for everyone.** `snapshot()` carries floor, direction, door,
  passengers, capacity, requests and availability. Clients draw nothing else.
- **One passenger per account.** Two devices on one account are one occupant.
- **Real capacity.** Boarding stops at the configured limit; a refusal leaves the
  player outside and does not move the car.
- **No client-driven state.** A press queues a request; only `step()` moves a car
  or changes a door phase.
- **Exit where you entered.** The outside spawn is derived once per car from its
  wall and reused on every served level, so a passenger leaves through the same
  doors.
- **Shell lifecycle.** A car with a trip, a call or a passenger reports
  `active: true`; an empty, still car reports `false`. The shell is never one
  shell per passenger.

## Use

```js
import { createMeridianElevators } from './shells/meridian.mjs';
import { createElevatorSystem } from './multiplayer/index.mjs';

const built = createMeridianElevators();          // 6 banks, 10 cars, 10 shells
const elevators = createElevatorSystem({ cars: built.cars });

elevators.call({ bankId: 'lift-atrium-north', floor: 1, direction: 'up' });
elevators.step(250);                              // authority tick
const view = elevators.view({ elevatorId: 'lift-atrium-north-1', userId, floor: 1 });
```

## Meridian configuration

Six banks, ten cars, read from `CORES` in `shared/resort-architecture.mjs`:

| Bank | Levels | Cars | Capacity | Access |
| --- | --- | --- | --- | --- |
| `lift-atrium-north` | B1, L1, L2, L9 | 2 | 10 | public |
| `lift-atrium-south` | B1, L1, L2 | 2 | 10 | public |
| `lift-west` | B1 – L8 | 2 | 8 | public |
| `lift-east` | B1 – L8 | 2 | 8 | public |
| `lift-rear` | B1 – L9 | 1 | 8 | public |
| `lift-service` | B1, L1, L2 | 1 | 6 | staff |

Level elevations are accumulated from the plan's own storey heights, so
B1 → L1 is 5.0 m, L1 → L2 is 9.6 m and L2 → L3 is 7.2 m. A trip takes the time
the distance needs, not a fixed animation length.

## Integration (not done yet)

The module is registry-compatible but **not installed**. The exact changes are
listed in [`../WHOLE-BUILDING-AUDIT-2026-12-09.md`](../../docs/WHOLE-BUILDING-AUDIT-2026-12-09.md):

1. `shared/meridian-shells.mjs` accepts a `lift` id tag, `level: null` and
   `vertical: true`, and excludes vertical shells from the per-level plate test.
2. The Node gateway and the Durable Object own one `createElevatorSystem`, run
   `step()` on their tick, and broadcast `snapshot()` to players in the car shell.
3. The client replaces the timer-based `ElevatorPanelModal` with the two panel
   views and requests a shell transition on entry.
4. The door mesh, call plate and inside plate are placed from `hardwareSpec()`.

## Checks

```bash
npm run check:elevators      # node --test scripts/elevators/tests/*.test.mjs
node scripts/check-meridian-shells.mjs   # the room registry is unchanged
```

The tests prove the module's behaviour. They do not prove a rendered cab, a
touch device, a browser session or two real accounts. Those are integration
tests and have not been run.
