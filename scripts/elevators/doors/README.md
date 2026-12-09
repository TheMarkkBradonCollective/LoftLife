# doors

`closed → opening → open → closing → closed`

## What it owns

- the four phases and the dwell timer;
- leaf times: 900 ms to open, 900 ms to close, 4.2 s open by default;
- `beginOpening()`, `beginClosing()`, `advanceDoors()`;
- opening from `closing` (a door-sensor re-open).

## Rules

- The doors are part of the car shell. Every player sees the same phase.
- Opening requires a stationary car; `canOpen()` refuses a moving car and a car
  in maintenance.
- Movement refuses to start unless the phase is `closed`, so a car never travels
  with an open leaf.
- `advanceDoors()` loops over phases in one call, so a 5 s server tick and a
  16 ms client frame compute the same phase and emit the same events
  (`doors_open`, `doors_closing`, `doors_closed`).

## Integration

The gateway calls `advanceDoors` through `multiplayer.step()` and broadcasts the
resulting phase in `snapshot()`. The client may predict the leaf animation from
`doorTimer`, but the phase it shows must come from the snapshot.
