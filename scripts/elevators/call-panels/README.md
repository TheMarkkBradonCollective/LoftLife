# call-panels

The plate beside the doors, outside the car.

## What it owns

- `callPanelView(system, { elevatorId, floor })` — the panel a player sees after
  tapping the call plate;
- `bankPanelView(system, { bankId, floor })` — the plate beside a multi-car bank;
- `pressCall(system, { elevatorId, floor, direction })`.

## Rules

- Two buttons only: Up and Down. `destinations` is `null`; there is no destination
  choice outside the car.
- Up is enabled only when a served floor exists above, Down only when one exists
  below.
- The panel is transient. It carries `autoCloseMs` (3.2 s) and is built on tap;
  it is never a permanent overlay.
- Pressing a call at a landing where a car already stands opens or re-opens that
  car's doors rather than adding a queue entry.
- The current floor and the car's direction are shown, so the player can tell
  whether the lift is coming.

## Tested

Two buttons, no destinations, a press adds exactly one call in that direction,
and a bank panel lists its cars without offering a destination.
