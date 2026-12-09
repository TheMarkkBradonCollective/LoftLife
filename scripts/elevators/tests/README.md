# tests

`npm run check:elevators` runs this folder with `node --test`.

## What is covered

- **core** — level validation, duplicate rejection, capacity clamp.
- **movement** — longer trips take longer, the indicator changes in transit, a
  car with open doors cannot depart.
- **doors** — the four phases, the dwell, a large tick crossing several phases,
  a closed door refusing to close again.
- **routing** — direction held, nearest stop, reversal, shared order, one car per
  landing call, a full car skipped.
- **panels** — two buttons outside with no destinations, illumination inside,
  per-player visibility, door controls.
- **ride** — call, wait, board, select, travel, arrive, exit at the right floor
  and the same door; two passengers with two destinations.
- **refusals** — full car, duplicate account, absent car, outside destination
  press, unserved floor.
- **shared state** — one floor/door/queue for all passengers, lifecycle active
  and idle, client presses cannot move a travelling car.
- **Meridian shells** — six banks, ten cars, ten unique shells, exits on every
  level, staff-only service lift, spawn geometry, units tiling their cores.
- **interface** — palette, real hardware sizes, transient panels.

## What is not covered

A rendered cab, a browser session, two real accounts over a socket, a physical
Android device at ~360 px, and the in-iso camera. Those need the integration work
and a live walkthrough; no test here claims them.
