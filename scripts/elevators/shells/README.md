# shells

One car, one networked room.

## What it owns

- the shell id: `meridian.lift.<bank>-<unit>`;
- a shell record in the same shape as `shared/meridian-shells.mjs` (id, name,
  category, capacity, access, exits, scripts, interactions, design key), with
  `level: null`, `levels: [...]` and `vertical: true` because a lift serves more
  than one level;
- the door wall: a bank core is split into one rectangle per car, and each car's
  door faces the room its bank opens into;
- two spawn points per car: just inside the doors and just outside them, both
  measured from that wall;
- the gate `validateElevatorShells()`.

## Rules

- The outside spawn is derived from the car's own wall and is reused on every
  served floor. Exiting at L6 puts the player in front of the same doors they
  entered at L1 — the door does not move because the floor changed.
- Every served level's public room is an exit of the shell. The arrival shell
  comes from `arrivalShellForLevel()`, so the lift lands in the room the building
  already calls its arrival room.
- The service lift is `staff` access and private; the public banks are public.
- Shell ids never collide with a room id. The Meridian registry currently
  rejects the `lift` tag; the patch is listed in the audit document.

## Meridian data

`meridian.mjs` reads `CORES` from the master plan. Cars per bank follow the core
width: two for the 8 m banks, one for the 7.2 m garden bank and the 4 m service
lift. Nothing is hard-coded to a coordinate.

```js
const built = createMeridianElevators();
built.banks.length;  // 6
built.cars.length;   // 10
built.shells.length; // 10
```
