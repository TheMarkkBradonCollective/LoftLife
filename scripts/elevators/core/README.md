# core

Car identity and state. No timing, no network, no rendering.

## What it owns

- the served level list, `{ number, label, name, elevation }`, sorted by height;
- the car: `{ id, bankId, shellId, unit, levels, capacity, mode, floor,
  elevation, direction, door, doorTimer, travel, passengers, carCalls,
  hallCalls, spawns, insideSpawn, revision, updatedAt }`;
- the indicator floor while a car is between landings.

State is plain JSON. `cloneCar()` is the only copy path, so a preview or a queued
operation cannot mutate the live car.

## Rules

- Two or more served levels, unique numbers, strictly increasing elevations.
  A bad list throws at construction, not at runtime.
- Capacity is clamped to 1–24; the default is 8.
- A car starts on a served floor with the doors closed.
- `levelLabelOf()` is the only place a level becomes text (`B1`, `L1`, …), so the
  panels and the directory cannot disagree.

## Integration

Any building supplies its own level list. Nothing in this folder knows about the
Meridian; `shells/meridian.mjs` builds the Meridian list from the plan.
