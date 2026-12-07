# LoftLife — Universal Click-to-Interact System

Every interactive object in LoftLife uses one system: click or tap it, the
avatar walks to a collision-checked position, and the action runs on arrival.
Keyboard players press **E** when already in range. There is no Open/Use
button, no interaction menu, and no proximity confirmation dialog.

This document is the standard. A new door, chair, counter, lift, mirror or
merchandise display registers a target here; it does not add its own controls.

## 1. Controls

| Input | Result |
| --- | --- |
| Tap an object (mobile) | Walk to it, then use it |
| Left-click an object (PC) | Walk to it, then use it |
| Left-click empty ground | Walk there (stands up from a seat first) |
| E near an object (PC, rebindable) | Use it immediately, or stand up from a seat |
| Tap/click the seat you are on | Stand up |
| Tap/click another seat | Stand, walk over, sit down |
| WASD / joystick | Cancel the pending interaction and walk manually |

Play View (third-person) and Isometric both accept interaction clicks. Play
View still uses Pointer Lock for empty-space mouse-look; a click that lands on
an interactable is an interaction instead of a cursor grab.

## 2. One pipeline

`shared/interactions.mjs` owns the rules:

- **Kinds** — `door`, `seat`, `bed`, `elevator`, `portal`, `npc`, `anchor`,
  `media`, `transit`. Each kind defines its interaction range, whether the body
  must walk first, and the pose it holds (`sit`, `lie`, `idle`, `wave`).
- **Registry** — `createInteractionRegistry()` stores normalised targets by id
  and answers "what is nearest this click point". Duplicate ids never create a
  second lookup path.
- **Approach** — `resolveApproach()` samples the builder's preferred standing
  point and a ring around the object against the *live* walkability predicate.
  If nothing is reachable it returns `null`; it never falls back to a
  straight-line point inside furniture or a wall.
- **Seat availability** — `planSeatInteraction()` returns
  `available | occupied | unreachable | invalid`, the approach point, facing
  yaw and whether the player is already in range.
- **Occupancy** — `occupiedSeatKeys()` derives occupied seats from
  authoritative player poses. Inside hotel suites the suite number is part of
  the space key, because every suite shares one local coordinate space.
- **Debounce** — `interactionAllowed()` and the door transition guard stop a
  double click from firing the same interaction twice.

`src/components/RoomViewport.tsx` implements the scene side once:

- `beginInteraction(target)` — the only function that moves the body to an
  object. It cancels any previous command, checks occupancy, resolves the
  approach, plans an A* path with the same walkability predicate as movement,
  and stores a pending action that runs on arrival.
- `seatTargetsNow()` — every seat in the current space (hotel lobby, suites,
  casino, food court, offices, restrooms, airport, plaza and city venues).
- `anchorTargetsNow()` — mirrors, closets, cafeteria/casino counters, boutique
  and Threads counters, fitting rooms, gift displays and airport desks.
- `walkToDoor()` — doors use the same pipeline; the leaf centre and stand point
  come from the built rig, so the same door id works in every interior.

The old per-location seat branches, the `seat[0]` lobby bug, the
Isometric-only door walk and the separate E-key door menu are gone.

## 3. Seating

1. Occupancy is checked first (`planSeatInteraction`). A taken seat reports
   `<label> is occupied.` and starts no movement.
2. The approach is the builder's standing point when walkable, otherwise the
   nearest reachable ring sample.
3. The avatar walks the A* path, then snaps to `seatPos`, faces `facingYaw`
   and holds `sit` — or `lie` on beds.
4. Clicking another walkable location stands the avatar up first, then walks.
   Clicking another seat stands, walks and sits in one interaction.
5. The seated pose, position and `room` are streamed with the regular pose
   message, so remote clients see the same seat, pose and height.

Occupancy is evaluated from authoritative poses rather than a client claim:
two clients looking at the same seat resolve the same occupant, and a stale or
modified client cannot reserve a seat it is not sitting in.

## 4. Doors and room transitions

Clicking or pressing E at a door:

1. Resolves the door leaf's live world position and its stand point.
2. Checks the authoritative door record (`locked`, `open`, permissions).
3. Walks the shared path if needed.
4. Opens the leaf when necessary and runs the same transition table as walking
   through it (`doorTransitionTarget`), positioning the avatar at the matching
   arrival point on the other side.
5. A locked or unauthorised door opens the existing permission panel instead of
   transitioning; a transition guard and cooldown prevent repeat triggering.

Both room↔hallway and interior↔exterior transitions use this path, including
suite entry, ensuite bathrooms, lobby amenity doors, the street entrance and
the airport/Threads thresholds. Entering by walking through an open leaf still
works and shares the same cooldown.

## 5. Multiplayer

- Seating pose, position, height and the suite number travel in the pose
  message (`src/net/realtime.ts`, `server/realtime.mjs`,
  `src/cloudflare/realtime.ts`). The server sanitises `room` to a short numeric
  id before rebroadcasting it.
- Seat occupancy, door state and door transitions are resolved from those
  authoritative fields, so every client sees one consistent state.
- Door actions remain validated by the existing authoritative door domain on
  both the Node gateway and the Cloudflare Durable Object.

## 6. Adding a new interactive object

1. Add a kind only if the physical rules differ; otherwise reuse `anchor` or
   `seat`. Ranges and animations live in `INTERACTION_KINDS`.
2. Register the object in `seatTargetsNow()` (if sittable) or
   `anchorTargetsNow()` with `{ id, label, x, z, range, run }`.
3. If it carries a mesh that should be clickable directly, add the group to
   `interactiveGroupsNow()`; anchors without a stable mesh are picked by ray
   proximity automatically.
4. Do not add a new click branch, walk helper, occupancy check or E-key path.
   `beginInteraction` is the only entry point.

## 7. Tests and verification

`server/test/interactions.test.mjs` covers registry lookup, approach sampling,
unreachable targets, individual-seat occupancy, suite isolation, in-range E
behaviour and debounce. Existing door, pathfinding and multiplayer suites
continue to run through the shared domain.

Manual checks:

- Click/tap a lobby sofa, a cafeteria seat, a suite armchair and a bed; each
  walks over and holds the correct pose.
- Click the same seat from another client; it reports occupied and does not
  move.
- Click a suite door, a hallway suite door and a lobby amenity door in both
  camera modes; each transitions once.
- Interrupt a walk with WASD or a new click; the previous interaction is
  cancelled.
- Disconnect, reconnect and confirm the seated pose reappears from the server
  snapshot.
