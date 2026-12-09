# floor-panels

The button plate inside the car, and the indicator above the doors.

## What it owns

- `floorPanelView(system, { elevatorId, userId })` — one floor per served level,
  the current floor, illuminated destinations, the door controls;
- `pressFloorButton()`, `pressDoorButton()`;
- `indicatorView()` — the same floor and direction for everyone.

## Rules

- The panel opens on **that player's screen only** when they tap the physical
  plate, and closes after `autoCloseMs` (5 s). It is never permanently displayed.
- Only a passenger can use it. An outside player gets `not_inside`.
- Pressing a floor adds one car call. The button is `illuminated` for every
  passenger, not just the one who pressed it.
- A floor that the car already stands at returns `already_here` and leaves the
  doors open instead of adding a pointless trip.
- Door open and close are requests. They work only from inside, only while the
  car is stationary, and only through the phase machine.
- Selecting a floor also records the passenger's destination, which is what
  marks "your floor" and what the exit uses.

## Tested

Outside players see disabled buttons; a passenger's press lights the floor; the
door buttons move the phase and re-open a closing door.
