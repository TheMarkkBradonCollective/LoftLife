# capacity

One passenger registry per car, projected from the gateway's own players.

## What it owns

- `occupantCount()`, `isFull()`, `canBoard()`, `board()`, `alight()`;
- `setDestination()` for a passenger's chosen floor;
- `setCapacity()` with a guard that capacity may not drop below the current
  occupancy.

## Rules

- A passenger is identified by account `userId`, not by connection. Two devices
  on one account are one passenger.
- Boarding needs an open door on a stationary car. A closed or moving car refuses
  with `elevator_absent`, which is what stops "entering an absent elevator".
- Boiling over the limit is impossible: `board()` checks the count itself, so a
  caller cannot bypass the cap.
- A refusal changes nothing: the car keeps its floor, its door phase and its
  current passengers.
- Exiting needs an open door and returns the floor that was actually reached.

## Not owned

The player registry stays in the gateway (`instance.members`). This module keeps
the projection for one car and never creates a second list of players.
