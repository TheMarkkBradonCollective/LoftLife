# multiplayer

The authority. Events in, snapshots out.

```js
const elevators = createElevatorSystem({ cars });
elevators.call({ bankId, floor, direction });
elevators.enter({ elevatorId, userId, floor });
elevators.pressFloor({ elevatorId, userId, floor });
elevators.exit({ elevatorId, userId });
elevators.step(dtMs);      // the only thing that moves a car
elevators.snapshot(id);    // the shared broadcast state
elevators.view({ elevatorId, userId, floor });
```

## What the reducer guarantees

| Requirement | How |
| --- | --- |
| Same floor, direction and door for everyone | all values live on the car; `snapshot()` is the only source |
| No duplicate passenger | one entry per `userId`; a second entry is `already_inside` |
| Capacity | `board()` refuses at the limit with `elevator_full` |
| No entering an absent car | `canEnterShell()` checks floor, travel and door phase |
| No conflicting requests | one queue; a bank call is assigned to one car |
| No desynced doors | only `step()` advances a phase; client messages are requests |
| Exit where you entered | the spawn comes from the car's own wall, not the floor |
| Shell lifecycle | `active` is true with a trip, a call, a passenger or a moving door |

## Event flow

1. A player taps the landing panel. `call()` dispatches to one car and returns
   the car id; the hall call joins that car's queue.
2. The car travels, arrives and opens its doors. Calls at that floor clear.
3. `enter()` records the passenger — the shell transition itself is the caller's
   (`{ t: 'shell', shell: car.shellId }` in the existing protocol).
4. Passengers press floors. Each adds a car call and a destination; all panels
   light the same button.
5. `step()` closes the doors, travels, arrives, opens, repeats until the queue is
   empty.
6. `exit()` returns the floor and the outside spawn; the caller sends the player
   to that floor's public room shell.

## Not wired

No gateway, Durable Object or client calls this yet. `snapshot()` is designed to
ride the existing `shell_state` / broadcast path without a new socket.
