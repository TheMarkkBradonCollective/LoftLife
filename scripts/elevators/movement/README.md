# movement

Real travel between two landings.

## What it owns

- a trapezoidal speed profile: 2.2 m/s cruise, 1.1 m/s² acceleration, a 900 ms
  minimum so a one-storey hop is still readable;
- `travelDuration(distance)` and `distanceAt(distance, time, duration)`;
- `startTravel()` and `advanceTravel()`.

## Rules

- Travel is refused unless the car is stationary, the doors are fully closed and
  the destination is a different served floor.
- Travel starts and ends in metres, not in floor counts. Unequal storey heights
  therefore give unequal trip times; B1 → L1 takes less time than L2 → L3.
- Arrival snaps the car exactly onto the landing elevation, clears the trip and
  sets direction `idle`; the caller then opens the doors.
- `displayFloor()` reports the last landing the car has passed, so the indicator
  updates during the trip rather than only at the end.

## Tested

Duration grows with distance, the indicator changes in transit, and a car with
open doors cannot depart. The travel profile is checked at both ends and in the
middle. Feel on a real screen is not tested.
