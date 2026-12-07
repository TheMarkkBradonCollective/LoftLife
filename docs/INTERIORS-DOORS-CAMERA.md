# LoftLife interiors, doors and ISO camera

This is the reference for the reusable systems added across the Grand Hotel lobby,
the hotel hallways, every suite/guest room, the ensuite bathrooms and the other
playable interiors. Each location keeps its own architecture; the systems below
are shared.

## Root causes found

1. **Doors were decoration.** The suite entry leaf was a mesh toggled by
   `roomDoorUnlocked` in App state; hallway and lobby doors were prop groups with
   hard-coded swing timers. There was no interaction range, no menu, no owner, no
   lock and no server state, so two players could not agree on a door.
2. **The bathroom had no door.** The ensuite doorway was an open gap. It was
   missing from collision, so the doorway could not be closed even visually.
3. **Interiors had no ceiling.** The lobby, hallways and suites were open to the
   sky. ISO cameras looked into the rooms from above, and exterior geometry was
   visible over the walls.
4. **Occlusion was wall-only.** `cutawayForCamera` hid whole walls but had no
   concept of a ceiling or upper geometry, so a ceiling would have blocked the
   ISO view permanently.
5. **ISO framing was aspect-blind.** One distance/FOV was used for every viewport;
   on a portrait phone the suite was cropped and the player tiny, while desktop
   had a lot of empty screen.
6. **Guest room and suites diverged.** The guest bathroom used a separate open
   plan with a parked decorative leaf; the suite bathroom had no leaf at all.
7. **Locks were client-local.** Any persistence was a saved room flag, not an
   authoritative per-door record.

## Door domain (`shared/doors.mjs`)

One module is used by the browser, the Node gateway and the Cloudflare Durable
Object:

- `createDoorState` / `sanitizeDoorState` — defaults, validation, `lockable`,
  interaction `range`, `revision`, `updatedAt`.
- `doorActionAvailability` / `applyDoorAction` — the only permission logic.
  Actions: `open`, `close`, `lock`, `unlock`, `enter`, `exit`.
- `nearestDoor` / `doorDistance` — prompt and walk-to target.
- `doorSyncPayload` — broadcast projection; `DOOR_IDS` / `isKnownDoorId`.
- `LOBBY_DOORS` — the public amenity set (lounge, restaurant, spa, restroom).

Door ids are stable strings:

| Kind | Id | Lockable by | Default |
| --- | --- | --- | --- |
| Suite entry | `suite-entry:<room>` | owner, staff/admin | closed, unlocked |
| Ensuite bath | `suite-bath:<room>` | owner, staff/admin | closed, unlocked |
| Housekeeping | `hallway:housekeeping:<floor>` | staff/admin | closed, locked |
| Amenity | `lobby:casino`, `lobby:food-court`, `lobby:boutique`, `lobby:offices`, `lobby:restrooms` | staff/admin | closed, unlocked, public |

Vacant suites have no owner: anyone may open an unlocked one, but only staff can
lock it. A locked door denies `open`/`enter`/`exit` to everyone without access.
`lock`/`unlock` close an open leaf first so a door can never be open while
locked.

## Physical door rig (`src/game/doorRig.ts`)

`createDoorRig` builds a real frame (jambs and head), a threshold, a hinged leaf
with panels, handles and an optional keypad LED. `setState(open, locked)` eases
the leaf with a frame-rate independent curve; `update(delta)` is called by every
interior. `setInteractionPoint` gives the prompt a world point and range, and
`setHighlighted` lights the frame when the player is in range. `doorBlocksPoint`
uses the rig's **world** rotation so hallway doors nested under rotated walls
collide correctly. Each interior exposes `interactiveDoors`, `ceilings` and (for
hallways) `setDoorStates`.

The suite entry door, the new bathroom door, every hallway suite door, the
housekeeping door and the lobby amenity doors are all rigs. Old auto-swing timers
and decorative parked leaves were removed.

## Interaction flow

1. Avatar walks physically; there is no teleport.
2. Each frame the viewport finds the nearest rig within its range. Only then is a
   prompt published (`Press E · Suite 201`, `… · Locked`).
3. Tapping the door (raycast) walks the avatar to the door's interaction point,
   then opens the menu; painting a prompt and pressing interact does the same.
4. `DoorActionsModal` reads the same shared availability code as the server, so
   disabled actions show why (`Only the owner can lock this door`). The doorbell
   remains available for a locked suite owned by someone else.
5. The action is sent to the authority. The leaf animates only from the broadcast
   record, so remote players see the same motion.

Collision reads the same record: a closed or locked suite door blocks its
doorway, a closed bathroom door blocks the ensuite doorway, and an open leaf does
not.

## Authority and persistence

Node gateway (`server/doors.mjs`, `server/realtime.mjs`):

- Client → `{ t: 'door', doorId, action }`.
- Server validates the id, rate-limits to 12 actions / 5 s per socket, resolves
  the actor from the authenticated session (never from the message), applies the
  shared permission rules inside a transaction, persists and broadcasts
  `{ t: 'door', door }` to the instance.
- Refusals are `{ t: 'door_error', code, message, doorId }` and are shown as a HUD
  hint. This includes `out_of_range` when the last known pose is not beside any
  of the door's interaction points (`shared/doors.mjs`). The range is a coarse
  anti-remote check, not proof of position: poses are client-reported.
- A pose whose `location` changes is treated as a portal transition and snaps
  the server position instead of counting as impossible movement. Without this,
  the gateway kept the previous room's coordinates after a doorway and rejected
  honest lock/unlock actions as out of range.
- `ready.doors` seeds public lobby doors plus the player's own suite/bathroom.
- SQLite table `door_states(door_id PRIMARY KEY, open, locked, revision,
  updated_at)` is created by `server/doors.mjs`; ownership is re-read from
  `suites` / live `guest_sessions`, so a client cannot claim a door.

Cloudflare Durable Object (`src/cloudflare/realtime.ts`) mirrors the same rules
and persists the map under the `door-states` storage key. Mutations are serialized
through a promise queue, so two players acting at once cannot interleave. Each
record carries a monotonically increasing `revision`.

Because the state lives on the server, a locked suite stays locked after logout
and after reload; it is re-sent in `ready.doors`.

Guests may enter another guest's suite while its entry door is unlocked and open.
The visitor renders the live guest layout, and a missing layout update is not an
eviction: only an explicit reset (or leaving the suite) ends the visit.

## Ceilings and ISO occlusion (`src/game/interiorOcclusion.ts`)

`buildInteriorCeiling` adds real ceiling geometry (suite 3.42 m, hallway 3.36 m,
lobby 4.97 m). `createInteriorOcclusion` registers ceiling/upper objects and
fades their material opacity analytically from the camera height above the
interior: above the ceiling → transparent, inside/below → fully opaque. There
are no raycasts, no per-frame allocations and no deletion; leaving the interior
restores opacity. Bathroom ceilings keep the existing `cutSide = 'ceiling'`
hide/restore path. Exterior world geometry remains hidden while inside an
interior. The player is always excluded from fading.

## ISO camera and mobile (`shared/camera-modes.mjs`)

`interiorFraming(halfExtent, aspect)` extends the suite orbit for narrow
viewports: the arm is scaled by `1/aspect^0.62` (capped at 1.85×), the eye is
lifted 10% in portrait, and the vertical FOV becomes 36° landscape, 42° portrait,
46° for very tall phones. `targetY`, minimum distance and polar limits are
unchanged, so orbit/zoom controls behave as before. A large aspect change (phone
rotation) refits the whole ISO arm around the avatar, not just its zoom limits,
so the character stays framed instead of being cropped; small desktop resizes
only widen the limits. Interior entry refits as before, and Play (third-person
follow) mode is untouched and keeps its own distance/FOV.

## Tests

Automated (`node --test`):

- `server/test/doors.test.mjs` — catalog, ownership from suite/guest records,
  owner lock/unlock, non-owner denial, staff unlock, persistence, rate limit,
  two real WebSocket clients observing one broadcast, relaunch persistence.
- `server/test/worker-doors.test.mjs` — the same contract against the Durable
  Object, including concurrent actions and storage round-trip.
- `server/test/camera-modes.test.mjs` — cutaway behaviour plus portrait vs
  landscape ISO framing, room-size scaling and FOV limits.
- Existing hallway/suite/bathroom layout and interior-zone tests guard the
  geometry changes.

Static checks: `npm run lint` (`tsc --noEmit`) and `npm run build` (Vite
production build).

## Field test evidence (this change)

Run in the cloud browser against `npm run dev:full`, guest "Door QA", suite 201:

- `artifacts/field-suite-iso.png` — suite in ISO with ceiling faded, entry and
  bathroom leaves visible.
- `artifacts/field-suite-door-prompt.png` — prompt appears only within range.
- `artifacts/field-suite-door-menu.png` — owner menu (Open / Enter / Lock).
- `artifacts/field-suite-door-open-settled.png` — leaf open after the broadcast.
- `artifacts/field-hallway-iso.png` — hallways, doors and no ceiling slab.
- `artifacts/field-hallway-202-menu.png` — unowned suite: lock disabled.
- `artifacts/field-bathroom-door-open.png` — real bathroom door open.
- `artifacts/field-bathroom-inside.png` — enclosed bathroom, mirror prompt.
- `artifacts/field-bathroom-portrait.png` — 390×844 portrait framing.
- `artifacts/field-lobby-iso.png`, `field-lobby-restroom*.png` — lobby ceiling
  gone from the ISO view and public restroom permissions.

## Two-browser door QA (this pass)

Two independent guests in one browser (the second tab stores its session keys in
`sessionStorage`): "Door QA" suite 201 and "Bob QA 2" suite 204, both on floor 2.

- `qa1-b-hallway-before-lock.png` — both in the hallway, suite 201 open.
- `qa3-b-sees-locked.png` — after the owner locked 201 from the hallway, the
  guest saw `Locked · Door QA` without a reload.
- `qa4-b-locked-menu.png` — the guest menu disabled Open/Enter ("This door is
  locked.") and Unlock ("Only the owner can unlock this door.").
- `qa6-out-of-range-rejected.png` — a raw door frame from across the hotel was
  refused by the live gateway with `door_error: out_of_range`.
- `qa7-a-unlocked-open-inside.png` — owner unlocked and opened 201 from inside.
- `qa11-b2-entered-suite-201.png` — the guest entered the open suite, read the
  live layout and stayed in `resident_room` 201 after the previous eviction bug
  was fixed.
- `qa12-b2-bath-locked-menu.png` — owner locked bathroom 201 while both were in
  the suite; the guest saw the lock and a fully disabled menu.
- `qa13-b2-in-bathroom.png` — after the owner unlocked/opened it, the guest
  walked through into the bathroom.
- `qa14-suite-landscape.png`, `qa15-suite-portrait.png` — suite 201 in ISO at
  1280×720 (arm 23.4 m) and 390×844 (arm 33.5 m); both keep the avatar framed.

Persistence was checked by reloading both browsers: suite 201 came back locked
at revision 15 for both, with the guest back in suite 204 and the bathroom still
at its open revision. The guest's entry, lock observation and denial were
observed live; the out-of-range rejection was observed on the guest's socket.

That pass left three gaps: lobby, hallway and bathroom were not captured at both
orientations, doorway collision was not exercised with real movement, and the
guest menu offered "Ring the doorbell" on a locked door that the gateway refuses.
The post-merge QA pass below closes them.

## Post-merge QA (7b64389)

### Physical doorway collision with two independent players

Two guests in one cloud browser, separate gateways sockets and separate room
allocations ("City Capture" in Suite 201, the second tab in Suite 202). Both
stood on the floor 2 corridor at suite 201's door and walked north with real
keyboard input while the owner changed the authoritative record.

| Door record | Player A (owner, 201) | Player B (visitor, 202) |
| --- | --- | --- |
| closed, revision 0 | stopped at z = -3.517, still in `hallway` | stopped at z = -3.517, still in `hallway` |
| locked, revision 1 | stopped at z = -3.517, still in `hallway` | stopped at z = -3.517, still in `hallway` |
| open, revision 3 | crossed to z = -3.906 and entered suite 201 (`room`) | crossed to z = -3.906 and entered as a visitor (`resident_room`) |
| closed again, revision 4 | stopped at z = -3.517, still in `hallway` | — (visitor had already entered; the record stayed closed) |

The leaf animation eases from the broadcast record, but collision reads
`open && !locked` immediately, so a remote player cannot walk through a closed
leaf and can walk through as soon as the owner opens it. The same pass locked
and reopened the bathroom and public restroom records and saw their leaves
block and clear their own thresholds.

### Automated collision regression

`server/test/door-collision.test.mjs` bundles the shipping TypeScript and builds
the real hallway, suite and lobby geometry headlessly. Two independent walkers
step against the client's own `isWalkable` / `isWorldPosWalkable` and assert:

- closed and locked suite leaves stop both bodies before the threshold;
- an open leaf lets both through, and closing it restores collision;
- south and east-end doors use their world rotation rather than world X;
- the suite entry, bathroom, lobby restroom and all six floors' suite doors
  block while closed;
- a body offset beyond the leaf width is wall, not doorway.

### Doorbell availability

`doorbellOffer` in `shared/doorbell-rules.mjs` is the menu's gate. It refuses
non-suite doors, unlocked doors, vacant suites, the owner, staff and guests, so
no visitor is shown a button the gateway will reject. The gateway still answers
`offline` / `not_in_room` at ring time, which the modal closes into a HUD hint.
Two clients were checked with suite 201 locked: the guest's menu showed
`Locked · City Capture`, disabled Open/Enter with "This door is locked.", the
owner-only Unlock, and **no Ring the doorbell row**. Unit coverage is in
`server/test/doorbell-offer.test.mjs`.

### Portrait and landscape interiors

Captured in the cloud browser at 1280x720 and 390x844 as a guest in suite 201:

- `artifacts/qa-2/lobby-landscape.png`, `lobby-portrait.png`
- `artifacts/qa-2/hallway-landscape.png`, `hallway-portrait.png`
- `artifacts/qa-2/suite-landscape.png`, `suite-portrait.png`
- `artifacts/qa-2/bathroom-landscape.png`, `bathroom-portrait.png`
- `artifacts/qa-2/guest-locked-door-menu.png`

Every interior keeps the avatar framed and the doors legible at both aspect
ratios. On the narrow suite view the far room edges sit outside the frame (the
character is centred and uncropped); this is the intended portrait trade-off,
not a cropped avatar. The lobby still reads brighter than the corridors, as
noted under Known limits.

### Third-person follow

`artifacts/qa-2/third-person-suite-landscape.png` and
`third-person-suite-portrait.png` show Play view behind the avatar after the ISO
changes. The mode still uses its own distance/FOV (`playViewDistance`) and was
not touched by the door or interior-framing work; the existing
`camera-modes.test.mjs` play-view assertions still pass.

### Multiplayer and portal regression

Both players stayed connected while the door changed. Opening suite 201 carried
the owner to `room` and the visitor to `resident_room` at the same frame, with
the visitor's live layout loaded; no movement rejection or reconnect appeared.
`npm test` (324 checks, including the Node gateway and Durable Object two-client
door suites) and `npm run build` / `npm run lint` all pass.

### Dev-only QA hooks

`?dev=qa-doorway` installs `window.__loftlife_qa` (React setters plus the
shipping `sendDoorAction`) and `window.__loftlife_qa_view` (live pose, door
records and the movement walkability function). `&slot=b` scopes that tab's
guest credentials to sessionStorage so a second tab is a genuinely separate
guest instead of sharing the first. Neither hook exists outside that URL.

## Known limits

- Interaction range and doorway collision are client-side health checks; the
  authority enforces permissions and state, but poses do not carry an interior
  floor, so the server cannot prove the player was beside the door.
- The lobby still reads brighter than the hallways; lighting was not re-authored
  in this pass.
- `lobby:lounge` exists in the catalog for parity with the public amenity set but
  has no separate opening in the current lobby geometry.
