# Meridian Phase 2 — independent room geometry and remodeling

This phase keeps the Phase 1 registry, the master plan and the shell-fenced
networking. It changes how the building is **built**: every shell now owns its
walls, floor finish, ceiling finish, furniture, hanging pieces, design lighting
and collision, and the renderer loads, unloads and rebuilds those rooms one at a
time.

One building. One master plan. Independently remodelable rooms.

## 1. The coordinate contract

`shared/meridian-coordinates.mjs` is the single source for geometry rules:

| Rule | Value / function |
| --- | --- |
| Wall thickness | `WALL_THICKNESS = 0.22 m` |
| Door height | `DOOR_HEIGHT = 2.3 m` |
| Ceiling gap | `CEILING_GAP = 0.12 m` |
| Floor elevation | `levelElevation(level)` — B1 = 0, L1 = 5.0, L9 = 43.4 m |
| Room volume | `shellVolume(shell)` — plan rectangle inset by half a wall |
| Shared wall | `sharedWallSegments(a, b)` — coincident edge, one line, one thickness |
| Door on a shared wall | `doorOnSharedWall(walls, door, room)` |
| Hallway opening | `circulationOpeningForShell(shell)` — same midpoint rule as the builder |
| Corridor width | `corridorWidth(shell)`, minimum 2.4 m |
| Exterior alignment | `shellFitsBuilding(shell)` — the shell volume stays on the plates |
| Contract gate | `validateGeometryContract()` — must return `[]` |

The builder imports the same constants, so a room cannot be drawn at a different
thickness or elevation than the plan says. `validateGeometryContract()` checks
every shell's volume, door span, corridor width, shared walls and the vertical
stack.

Suites are special: their plan rectangle is a 2.4 × 1 m door marker, so
`shellVolume()` returns the tested 14 × 14 m suite anchored at that marker.

## 2. One geometry unit per room

`buildPlanInterior` (`src/game/resort/resortBuilding.ts`) creates a
`ShellGeometryUnit` per plan room instead of building everything into the level
group:

```
level group
├─ floor plates, perimeter walls, plate ceilings, lifts, stairs   (shared)
├─ concourse benches and planters                                 (shared)
├─ shell:meridian.l1.lobby-bar
│  ├─ shell-walls   (four walls, openings and headers)
│  ├─ shell-decor   (floor finish, furniture, design overlay, room light)
│  └─ shell-upper   (pendants, chandeliers, ceiling finish)
├─ shell:meridian.l1.information
└─ ...
```

Each unit exposes `build(design)`, `attach()`, `detach()` and `dispose()`.
`build()` is deterministic: it clears only that unit's three groups, rebuilds the
room from the plan, and puts its blockers, seats and interaction anchors back
into the live arrays. Rebuilding one room cannot touch a neighbour because the
neighbour is a different group with its own arrays and its own RNG seed.

Four cabanas share one plan space, so `geometryIdForShell()` maps all four shell
ids to one `meridian.l9.roof-cabanas` geometry block. Loading one loads the
block; unloading the last cabana releases it.

Everything structural stays outside the units: floor plates, the exterior
perimeter, plate ceilings, concourse dressing, lift banks and stairs. A loaded
room can never remove a hallway or a shared wall.

## 3. Design-driven geometry

`applyShellDesign()` adds the room's own finish layer:

- floor slab inside the room rectangle,
- ceiling plane (only when the room's walls reach the structural ceiling; an
  open pavilion must not be sealed),
- wall paint on that room's wall meshes,
- one room light from the lighting mood and lux,
- the supported feature fit-out (`reading_nook`, `planter_bed`,
  `display_table`, `stage`).

Finish materials are cached by finish id and shared across rooms. Unloading one
room never disposes a material another room is using.

The committed `SHELL_DESIGN_OVERRIDES` are applied to the live geometry (for
example the nightclub's concrete floor and night lighting). Persisted designs
take the same path through `ShellGeometryManager.setDesigns`.

Phase 3 adds the design studio's own furniture: `design.placements` is drawn as
one real mesh per piece inside the same `shell-decor` group, with the piece's
rotated footprint in that room's collision list. See
[`MERIDIAN-PHASE3.md`](MERIDIAN-PHASE3.md).

**Limit:** the design record's `furniture` string list is still the theme list
and is not a placement list. The theme's own furniture is built by
`finishRoom`/`furnishRoom`; replacing it from the catalogue is not implemented.

## 4. Shell-aware loading

`src/game/resort/shellGeometry.ts` wraps a level's units:

- `setFocus(x, z)` plans the resident set with
  `planShellLoading()` (rectangular distance, hysteresis, no duplicates);
- `unload()` detaches the group, removes its collision/seats/anchors and
  disposes its geometry;
- `load()` rebuilds the room from its current design and reattaches it;
- `rebuild(id, design)` rebuilds one room in place;
- `setDesigns()` rebuilds only the loaded rooms whose design changed.

Circulation units are `alwaysLoaded`, and the load radius is larger than the
unload radius, so a doorway never opens onto a hole and an edge room cannot
flicker. Phones use smaller radii.

`RoomViewport` creates one manager for the lobby and one per amenity interior,
and calls `setFocus` from the frame loop with the avatar's local position. This
never changes the player pose, the network location or presence.

## 5. Persistent, versioned designs

`server/meridianDesigns.mjs` stores designs in the existing Node SQLite database
(`server/db.mjs`):

- `meridian_room_designs` — one current record per shell;
- `meridian_room_design_revisions` — append-only history, primary key
  `(shell_id, revision)`.

Publishing validates with `shared/meridian-room-design.mjs`, increments the
revision, checks `expectedRevision` (409 on conflict) and writes both rows in one
`tx()`. A rollback publishes the old payload as a **new** revision, so history is
never erased. A patch is merged onto the stored record, so changing the floor
does not reset the lighting.

Permissions: staff may edit any shell; a suite owner may edit their own suite;
venue shells are staff-only. Reads are public.

### API

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/meridian/designs?level=N` | public — persisted designs for one level |
| GET | `/api/meridian/designs/:shellId` | public — current design (stored or default) |
| POST | `/api/meridian/designs/:shellId` | suite owner / staff — `{ design, expectedRevision }` |
| GET | `/api/meridian/designs/:shellId/history` | suite owner / staff |
| POST | `/api/meridian/designs/:shellId/revert` | suite owner / staff — `{ revision, expectedRevision }` |

Client methods: `api.meridianDesigns`, `api.meridianDesign`, `api.publishMeridianDesign`,
`api.meridianDesignHistory`, `api.revertMeridianDesign`.

Phase 3 adds the visual editor and the live draft: see
[`MERIDIAN-PHASE3.md`](MERIDIAN-PHASE3.md). The API, revisions, permissions and
the renderer path are unchanged.

## 6. B1 floor mapping

The marketplace is floor 0. Fixed in:

- `shared/presence.mjs` — `normalizedFloor(0) === 0`;
- Node and Durable Object pose clamps — `0..9`;
- `src/App.tsx` — `presenceFloor` and `currentMapLevel` return 0 for the
  marketplace.

Shell resolution already used level 0, so the marketplace now reports the same
floor in presence, the map and the shell registry.

## 7. Tests

`server/test/meridian-geometry.test.mjs` (15 tests):

1. elevations, wall thickness, every shell volume, exterior alignment;
2. volume inset and floor elevation per shell;
3. shared-wall alignment and thickness;
4. door-on-shared-wall inclusion and rejection;
5. real L2 room openings on their corridor and own wall;
6. cabana geometry-unit mapping;
7. load near / unload far with no duplicates;
8. circulation and focused rooms never unload;
9. phone resident set smaller than desktop;
10. shared asset ledger: one instance, refcount, last-user disposal;
11. design change leaves neighbours unchanged and stays valid;
12. publish → revision 2 → rollback to revision 1 as revision 3;
13. owner/staff permission and guest refusal;
14. invalid design (422) and stale revision (409);
15. persistence across a **new process** reading the same SQLite file.

Plus the existing suite, including shell-fenced presence, transitions and
capacity. `npm test` result for this branch: **587 pass, 0 fail, 3 todo**.

## 8. What was verified, and what was not

Verified in this workspace:

- `npx tsc --noEmit` — 0 errors.
- `npm run build` — success.
- `npm test` — 587 pass, 0 fail.
- `node scripts/check-meridian-shells.mjs` — 483 shells, 0 problems.
- Live browser: the suite renders; the scene contains **162 shell groups**;
  the lobby manager reports **50 units, 11 always loaded**.
- Live focus: moving geometry focus to the atrium unloaded **2 rooms**
  (75 → 73 shell groups, 50 → 48 loaded), with no error.
- Live remodel: rebuilding `lobby-bar` with a marble floor and night light added
  its floor and light, changed its mesh count 139 → 140, and left the
  neighbouring `information` desk at **41 meshes, unchanged**.
- HTTP: publish (201, revision 1), list (200, design present), history (200).

Not verified:

- Android or desktop clients. No real client was available; no cross-platform
  multiplayer claim is made.
- Walking between shells in the live browser. Geometry load/unload was exercised
  through the renderer's own focus entry point, not by walking.
- Persisted design application after a page reload. Phase 3 verified a studio
  publish and the stored placement, but not reloading the page and seeing the
  published room from the stored record.
- Furniture-list replacement from a design (see section 3).
- The Phase 3 studio, its drag interaction and real two-client multiplayer are
  recorded in [`MERIDIAN-PHASE3.md`](MERIDIAN-PHASE3.md).
