# LoftLife maps and navigation

The building map is one canonical model shared by the full-screen map, the HUD
minimap and the multiplayer map layer. It is generated from the same architecture
that builds the 3D hotel, so a room cannot appear on the map where the world has
no room.

- Model: [`shared/building-map.mjs`](../shared/building-map.mjs)
- Full map UI: [`src/components/BuildingMapModal.tsx`](../src/components/BuildingMapModal.tsx)
- Canvas renderer: [`src/hud/buildingMapDraw.ts`](../src/hud/buildingMapDraw.ts)
- Minimap: [`src/hud/MiniMap.tsx`](../src/hud/MiniMap.tsx)
- Architectural plan reference: [`BuildingDirectoryModal`](../src/components/BuildingDirectoryModal.tsx)
- Tests: [`server/test/building-map.test.mjs`](../server/test/building-map.test.mjs)

## 1. Source of truth

Nothing in the map module invents a floor plan. It reads:

| Module | Supplies |
| --- | --- |
| `shared/hotel-architecture.mjs` | The nine levels, every plate and room rectangle, wings, lift/stair shafts and the 14 × 14 m suite plans |
| `shared/hotel-layout.mjs` | The 65 suite numbers, room allocation, floor names and movable lift stops |
| `shared/hotel-door-geometry.mjs` | Corridor door centres and the standing point in front of a suite |
| `shared/stairs.mjs` | Stair landings and the legal up/down destination for each location |

`validateArchitecture()` remains the structural authority for the building.
`validateBuildingMap()` adds map-specific checks (unique ids, doors inside
plates, 65 suites, aligned cores, a connected graph, searchable cores).

The architectural drawings in `docs/architecture/` and
`BuildingDirectoryModal` remain available as the exact plan reference. The
interactive map is derived from the same numbers and is the layer used for
position, search and routing.

## 2. Stable identifiers

Every record is addressed by a string that survives renames:

| Record | Shape | Example |
| --- | --- | --- |
| Building | `building:<slug>` | `building:niagara-loft` |
| Floor | `<buildingId>/floor:<n>` | `building:niagara-loft/floor:5` |
| Space / room | `<buildingId>/floor:<n>/space:<spaceId>` | `building:niagara-loft/floor:1/space:lobby-reception` |
| Suite | `<buildingId>/suite:<number>` | `building:niagara-loft/suite:508` |
| Core | `<buildingId>/floor:<n>/core:<coreId>` | `building:niagara-loft/floor:9/core:elevator-main` |
| Scene | `<floorId>/scene:<location>` or `<suiteId>/scene` | `…/floor:5/scene:hallway` |
| Nav node (internal) | `walk:<n>:<spaceId>`, `core:<n>:<coreId>`, `stair:<n>` | `walk:5:suite-508` |
| Search / route target | Any id above, or `floor:<n>`, `suite:<number>` | `suite:508` |

Room **ids** come from the architecture (`lobby-entrance`, `suite-508`,
`roof-pool`). Display names may change without breaking a route, a shared
destination or a saved location. Client-side map clicks may pass the short form
(`suite:508`, `floor:9`); `mapLocationById()` resolves both forms.

## 3. Scene model

A scene is the drawable layer for the player's current interior:

```js
{
  id, kind: 'floor' | 'suite' | 'interior',
  location, level, label,
  bounds: { x, z, w, d },
  plates: [...],   // real floor slabs
  spaces: [...],   // rooms with rects, kind and access
  doors: [...],    // door points and owners
  cores: [...],    // lifts and stairs
  zones: [...],    // suite/interior zones
  height,
  offset: { x, z },
  anchorSpaceId
}
```

- **Floor-bound interiors** (`lobby`, `hallway`, `casino`, `rooftop`,
  `resort-wing`, `entertainment-wing`) reuse a floor scene and add an offset.
  The player's local coordinates are converted into plan coordinates by that
  offset.
- **Suites** (`room`, `resident_room`) are standalone 14 × 14 m scenes. The
  corridor is not drawn inside a suite; the plan shows the suite envelope and
  its zones.
- **Portal interiors** (`food_court`, `boutique`, `offices`, `restrooms`) are
  standalone scenes at their real world sizes.

`mapSceneForLocation(location, { floor, room })` returns `null` for the outdoor
city, which keeps the existing city map in charge outside the building.

## 4. Coordinate conversion

World coordinates are X/Z metres; plan Y/depth is Z. Floor-bound interiors have
a documented offset from the architecture:

| Location | Offset |
| --- | --- |
| Lobby, hallway, casino, rooftop | `0, 0` (interiors are already plan-local) |
| Resort wing (Level 1) | `+44.4, -3.2` |
| Entertainment wing (Level 2) | `0, -29.1` |

`scenePoint(scene, pose)` converts a live pose into plan coordinates;
`sceneLocalPoint(scene, point)` converts back. The map never stores a second
position for the player: the marker is drawn from the same `playerPoseRef` that
drives the avatar, every frame.

## 5. Navigation graph

`mapNavigationGraph(permissions)` returns nodes and neighbours. It is built from
walkable space rectangles plus explicit connections:

- Shared walls/overlaps between public rooms.
- Documented doors (`doorPoint()`), including suite entries and wing doors.
- Corridor-to-suite-entry edges, gated by suite permission.
- Lift shafts: a node on every served level, with vertical edges.
- One continuous stairwell chain from Level 1 to Level 9.
- The lobby casino door as a cross-level door.

Edges carry `kind` (`walk`, `door`, `elevator`, `stair`), `point`, `label`,
`cost` and `vertical`. A graph node for a private suite is only created when the
viewer may enter it; the same applies to staff-only service rooms.

## 6. Route calculation

`planMapRoute({ from, targetId, permissions })` and
`planMapRouteBetween(level, spaceId, targetId, permissions)` run Dijkstra over
the permitted graph.

`from` is the live state:

```js
{
  location: 'hallway',
  floor: 5,
  room: null,
  pose: { x, z }
}
```

The result:

```js
{
  ok, reason, message, level,
  target: { id, level, name, spaceId, ... },
  steps: [{ kind, label, level, point }],
  pointsByLevel: { 5: [...], 9: [...] },
  destinationPoint, distance,
  usesElevator, usesStairs
}
```

Rules:

- Routes only traverse permitted spaces. A private suite without permission is
  refused with `reason: 'private'`; a service room without staff access is
  refused with `reason: 'staff_only'`.
- A refusal still reports the destination floor so the map can open the right
  level without drawing a false route.
- Cross-floor routes step through the lift or stair node and continue on the
  destination floor. `pointsByLevel` lets the minimap and full map draw the
  relevant segment independently.
- There are no wall-crossing shortcuts: unconnected rooms are not joined by
  proximity alone.

## 7. Search

`searchMapLocations(query, { level, limit })` searches every floor at once:

- Suite numbers (`301`, `Suite 508`) resolve to the suite entry and its floor.
- Amenities use aliases (`reception`, `cafeteria`, `casino`, `rooftop pool`,
  `elevators`, `shops`, `restrooms`, `spa`, `theatre`).
- Lift and stair cores are searchable and return their real floor.
- Results carry the stable target id, floor, floor label, space id and access
  class. Selecting a result switches the map to that floor, centres the room and
  starts from the same `MapTarget` contract used by the HUD.

Search never exposes a suite interior; a suite result points at its corridor
door.

## 8. Permissions

`permissions` is the single input used by search, routing, markers and
multiplayer projection:

```js
{
  suiteNumber: '508',        // the player's suite
  guestRoomNumber: '402',    // borrowed guest suite, when applicable
  allowedSuites: ['508'],
  unlockedRooms: ['508'],    // suites whose door this player may open
  staff: false               // admin/founder/moderator/staff
}
```

A suite is reachable when it is the player's suite, their guest room, or it was
explicitly unlocked for them. Staff-only rooms need `staff: true`. Public rooms
and vertical cores need no permission.

## 9. Minimap integration

`App.tsx` computes one `buildingScene` and one `mapRoute` from the player's live
location and passes both to `GameInterface` → `MiniMap` and to
`BuildingMapModal`. The minimap therefore cannot disagree with the full map:
both draw the same scene object, the same destination and the same route.

- The minimap shows the current floor, walls, nearby rooms, the live player
  arrow, friends on the same floor and the current route segment.
- The HUD map button opens the building map indoors and the existing city map
  outdoors.
- Navigation stays active after the full map closes, so the minimap can guide
  the player; cancelling clears the target, the route and destination sharing.
- The full map adds floor selection, global search, zoom/pan/pinch, reset and
  the destination card.

`mapFriendsForScene(scene, remotePlayers, { viewerSuite })` converts remote
presence into the current scene. It drops players on other floors and players
inside private suites. A player inside a suite is only shown to a viewer in that
same suite.

## 10. Multiplayer location events

The existing pose stream was extended, not duplicated:

```jsonc
{ "t": "pose", "x": 1.2, "z": -3.4, "yaw": 0.8,
  "location": "hallway", "floor": 5, "zone": "hotel",
  "room": null, "destination": "suite:508" }
```

- `destination` is **opt-in**. It is a stable map id, never a raw position.
- The Node gateway (`server/realtime.mjs`) and the Cloudflare worker
  (`src/cloudflare/realtime.ts`) validate it against the map-id shape and relay
  it in `publicPlayer`.
- The client only sends it while the player has "Share destination" on and a
  route is active. Turning the toggle off sends `null`.
- `floor` is carried in both realtime implementations so friend markers land on
  the right storey.
- A shared destination is only rendered to viewers who can already see that
  player. Private suite positions remain hidden.

Group navigation is therefore: a player shares a destination, nearby players on
the same floor see it in the map's "Shared destinations" list, and each viewer
plans their own permitted route to that id.

## 11. API surface

| Export | Purpose |
| --- | --- |
| `MAP_BUILDING_ID`, `MAP_BUILDING_NAME`, `MAP_FLOOR_COUNT`, `MAP_ACCESS` | Constants |
| `mapFloors()`, `mapFloor(level)` | All floors / one floor |
| `mapSuites()`, `mapSuite(number)` | Suite index |
| `mapSceneForLocation(location, options)` | Drawable scene for the current interior |
| `scenePoint(scene, pose)`, `sceneLocalPoint(scene, point)` | Coordinate conversion |
| `searchMapLocations(query, options)` | Global search |
| `mapLocationById(id)` | Resolve a short or full target id |
| `planMapRoute(options)`, `planMapRouteBetween(...)` | Route calculation |
| `mapNavigationGraph(permissions)` | Inspectable graph |
| `mapFriendsForScene(scene, players, options)` | Permission-aware friend markers |
| `validateBuildingMap()` | Structural map acceptance |

React/Canvas interfaces: `BuildingMapModal` accepts `scene`, `currentLevel`,
`playerPoseRef`, `permissions`, `remotePlayers`, `target`, `route`,
`shareDestination` and callbacks; `drawBuildingMap` / `drawMiniMap` accept the
scene, pose, route, destination, friends and a zoom/pan transform.

## 12. Future city map

The `MapScene` contract is intentionally map-agnostic: plates, spaces, doors,
cores, offsets and a route keyed by floor/layer. A future city map can produce
the same scene shape from street, block, business and transit data and reuse
search, routing and the renderer. No city geometry has been invented in this
module; outdoors the existing city map remains the active map.

## 13. Screenshots

| Suite plan with live position | Rooftop level |
| --- | --- |
| ![Suite 811 plan with player marker](screenshots/map-suite-811.png) | ![Level 9 rooftop plan](screenshots/map-rooftop.png) |

| Cross-floor route to reception | Private suite refused |
| --- | --- |
| ![Lobby route from Suite 811](screenshots/map-lobby-route.png) | ![Private suite access required](screenshots/map-private-denied.png) |

![HUD minimap showing the route to the suite door](screenshots/minimap-suite-route.png)

## 14. Verification

```bash
node --test server/test/building-map.test.mjs
npm run lint
npm run build
```

The map acceptance suite covers:

- Nine floors, every architecture space and core rectangle, all 65 suites.
- Lift service sets and the continuous stair chain (including 8 → 9).
- Coordinate conversion, including the resort wing offset.
- Global search for suites, reception, cafeteria, casino, rooftop pool, lifts
  and shops.
- Same-floor and cross-floor routes, lift/stair usage, private and staff denial,
  and routes starting inside a suite.
- Scene/floor id agreement (the minimap and full map source).
- Friend privacy: suite positions hidden from other residents, same-suite
  visibility and shared-destination projection.

### Known limitations

- Suite scenes show the suite envelope and functional zones, not every piece of
  furniture; the architectural drawing remains the detailed plan.
- The city has no map data in this module by design; the city map is unchanged.
- Touch gestures, pinch zoom and real multiplayer sharing require a browser or
  device session; they are implemented but not covered by the Node tests.
