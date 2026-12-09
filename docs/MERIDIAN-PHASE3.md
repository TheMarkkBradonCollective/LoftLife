# Meridian Phase 3 — room design studio and multiplayer shells

> Phase 4 builds on this studio. It moves the entry point into the building HUD
> for staff, adds a management workspace, a room dashboard and an original asset
> library. See [`MERIDIAN-PHASE4.md`](MERIDIAN-PHASE4.md). The persistence,
> validation, revisions and shell integration below are unchanged.

Phase 2 gave every Meridian shell its own geometry unit, load manager and
versioned design record. Phase 3 makes that architecture usable:

- a visual design studio that edits one room's furniture, finishes, lighting
  and décor, previews it on the real room geometry, and publishes through the
  existing design API;
- real furniture placements inside the room's own volume, stored in the same
  design record and revision history;
- the shell → multiplayer location link, with the server's confirmed room,
  live occupancy and capacity refusal shown to the player;
- tests for the studio contract and for real WebSocket multiplayer occupancy.

Nothing in Phase 2 was replaced. The coordinate contract, `ShellGeometryUnit`,
`ShellGeometryManager`, `shared/meridian-room-design.mjs` and
`server/meridianDesigns.mjs` are still the one implementation.

## 1. Furniture placements

`shared/meridian-furniture-catalogue.mjs` is the shared catalogue: 24 pieces
with a kind, size and colour. A design may now carry:

```json
"placements": [
  { "uid": "p1", "catalogId": "sofa", "x": 28, "z": -12, "yaw": 0, "scale": 1 }
]
```

`x` and `z` are level-local plan metres. `shared/meridian-room-design.mjs`
validates every placement against `shellVolume(shell)`:

- the catalogue id must exist;
- the uid must be unique and short;
- yaw is normalised, scale must be 0.5–2;
- the **rotated footprint** must keep 5 cm clear of every wall;
- at most 48 pieces per room.

The server stores placements with the rest of the design, so they are covered by
revision history, rollback, reset and the owner/staff permission check. The
renderer draws one real mesh per placement inside that shell's `shell-decor`
group and adds its blocker to that room's own collision list. Rebuilding
`lobby-bar` cannot move the information desk, the reception or a hallway.

## 2. The design studio

`src/components/MeridianDesignEditor.tsx` is a real editor panel over the live
3D scene:

| Control | Behaviour |
| --- | --- |
| Room list | `GET /api/meridian/editable` — staff get every plan room, an owner gets their suites |
| Furniture | add from the catalogue, select, remove, drag in the 3D scene, X/Z sliders, rotate, scale |
| Finishes | floor, wall and ceiling from the shared finish lists |
| Lighting | mood, lux and colour temperature, plus the supported décor features and signage |
| Publish | `POST /api/meridian/designs/:shellId` with the loaded revision (409 on conflict) |
| History | `GET …/history`, restore any revision (published as a new revision) |
| Reset | `POST …/reset` — publishes the compiled default as a new revision |

The renderer side is `designStudio` on `RoomViewport`:

- it loads the shell's geometry unit and rebuilds only that unit with the draft;
- it switches to the interior that owns the room, hides the player and the
  room's own walls, and frames the room from above;
- picking a piece in the 3D view selects it; dragging clamps the piece to the
  room volume and commits the final position to the draft;
- closing the studio fetches the published design and rebuilds the room, so a
  draft is never left visible.

The panel only lists shells with shell geometry units (B1, L1 and L2 plan
interiors). Suite interiors use the existing room editor; the design API still
accepts an owner's suite design, but the shell-geometry preview is not offered
for suites. This is listed as incomplete below.

## 3. Shells are real multiplayer locations

`shared/meridian-shells.mjs` already owned access, capacity, occupancy and
exits, and the Node gateway and Durable Object already resolved every entry
through `resolveShellEntry()`. Phase 3 connects the client to that result:

- `App` resolves the local shell from the interpolated pose with `shellAt()` and
  sends the shell in the 10 Hz pose stream;
- an explicit `t: 'shell'` transition is sent when the resolved shell changes
  (`RealtimeClient.enterShell`);
- the server answers with `shell_state` (name, count, capacity, exits) and
  broadcasts `shell` changes to the room;
- the client now keeps the confirmed `ShellState`, shows `name · count/capacity`
  in the HUD, and updates the count on joins and leaves;
- a refused entry (`shell_full`, `shell_forbidden`) never becomes the reported
  shell: the last accepted room is kept for 5 seconds and the server's message
  is shown, so a full room cannot create a ghost occupant;
- disconnecting closes the room membership in the same registry, so occupancy
  and presence cannot retain a stale player.

The shell is a fence over presence, voice and 3D co-presence; it is not the
same thing as loading geometry. Geometry can load ahead of a player and unload
behind them without changing their network location.

## 4. Permissions

`editableShellsFor(actor)` returns only what the actor may edit: every shell for
staff, only owned suites for a player, nothing for a guest. The studio is a
convenience view; every publish calls `canEditShellDesign()` again in
`server/meridianDesigns.mjs`. Editing one room never grants access to another.

## 5. Tests

New files:

- `server/test/meridian-design-studio.test.mjs` (11 tests): inside/outside
  placement, rotated footprint, unknown furniture, uid/scale/yaw limits, drag
  clamping, publish + persist, neighbour isolation, revision + rollback,
  invalid publish is not stored, reset keeps history, owner/staff/guest
  permissions, editable room list, full design isolation.
- `server/test/meridian-multiplayer.test.mjs` (6 tests) against a real Node
  gateway and real WebSocket clients: two players in one room count as two,
  separate rooms have separate counts and are not the same scene, leaving and
  disconnecting clean occupancy, a full room refuses the next player and keeps
  their old room, unknown/private/staff rooms are refused, and the lift/stair
  routes from the arrival hall to the roof and cabanas resolve.

`npm test`: **604 pass, 0 fail, 3 todo**.

## 6. Verified in this workspace

- `npx tsc --noEmit`: 0 errors.
- `npm run build`: success.
- `npm test`: 604 pass.
- Live browser (this branch, fresh API on 8899):
  - the design studio opened from Suite 402;
  - the room list contained every B1, L1 and L2 plan room;
  - selecting **Lobby Bar & Coffee** framed that room in 3D and hid the suite;
  - adding a sofa drew it in the room with a selection outline;
  - **Publish design** created revision 1, and the API returned the stored
    placement;
  - the panel reported `Published revision 1` and `revision 1`.
- Screenshot: `docs/screenshots/meridian-phase3-design-studio.png`
  (Lobby Bar & Coffee, revision 1, the placed sofa selected in the room).

## 7. Not verified, and known limits

- **No Android, iOS or desktop client was available.** Cross-platform
  multiplayer was not tested; the WebSocket tests use the Node gateway and real
  sockets, not two device clients.
- **No two-browser walk test.** Room occupancy, capacity and co-presence were
  tested over real WebSockets, not by walking two avatars through a door.
- **Dragging with a real pointer** was not exercised in the browser session.
  The code path is live (raycast pick, floor plane, volume clamp), and the
  slider path was used; a pointer drag was not.
- **Suites are not previewable in the studio.** They keep the existing room
  editor. The design API and its owner permission apply to suites, but the
  shell-geometry preview does not.
- **The rooftop (L9) is not in the studio.** It uses a bespoke rooftop builder,
  not plan shell units. Its shells still work as multiplayer locations.
- **The `furniture` string list is still the theme list.** Placements add the
  room's own pieces; replacing the theme's built-in furniture from the
  catalogue is not implemented.
- Voice range and chat still use the existing shell fence; no new voice test was
  added for the studio.
