# LoftLife room customization

Default furnished room templates, per-room assignment, authorized editors and
conflict-safe saving, built on the existing suite builder. Every room can be
rearranged, saved, left and found again exactly as it was left.

## 1. Implementation audit (what already existed)

| Area | Found in the repository | Reused? |
| --- | --- | --- |
| Room shells | 483 Meridian shells (`shared/meridian-shells.mjs`), 281 suites with six suite types (`shared/resort-architecture.mjs`) | Yes |
| Furniture catalog | 476 authored items (`shared/catalog/expansion.mjs`, `src/game/catalog.ts`), 53 wardrobe pieces | Yes |
| Suite builder | `src/game/roomBuilder.ts`, `src/game/gridMath.ts`, `src/hud/BuildPanel.tsx`, App build state | Yes |
| Placement rules | 1 m grid, footprints, wall openings (`shared/room-walls.mjs`), bathroom/closet/door/circulation check (`src/game/roomLayoutCheck.ts`) | Yes |
| Preview before confirm | placement ghost plus confirm/cancel in the build overlay | Yes |
| Undo / redo | `history` and `redoStack` in `src/App.tsx` | Yes |
| Persistence | `suites.items_json`, `surfaces_json`, `mood` in `server/db.mjs`; `saveSuite` in `server/worlds.mjs` | Yes |
| Live sync | gateway `room` state messages, `session.publishRoomLayout`, visitor event handling in `src/App.tsx` | Yes |
| Guest rooms | ephemeral guest layout channel (`shared/guest-layout.mjs`) | Yes |
| Ownership | one suite per account; `getSuiteFor` access rules | Yes |
| ISO camera | `shared/camera-modes.mjs`, wall cutaway buckets in `roomBuilder.ts`, `interiorOcclusion`, wall-item visibility per frame in `RoomViewport.tsx` | Yes |
| Templates | only three starter presets (`ROOM_PRESETS`) and six creator themes; no home-type templates | **Added** |
| Permissions | owner-only room writes; no editor grant | **Added** |
| Conflicts | last-write-wins; revision existed only in memory on the gateway | **Added** |

**Two furniture systems exist.** Player suites use the 14 × 14 grid builder and
`suites.items_json`. Shared venues and building spaces use the Meridian design
studio (`server/meridianDesigns.mjs`), which is staff-only and stores into
`meridian_room_designs`. This work deliberately extends the player-suite system
and leaves the venue system alone, so there is no second registry, furniture
engine or persistence path.

Nothing was duplicated: the new template list emits ordinary `PlacedItem`
records that go through the existing `sanitizeRoomState`, the existing builder
and the existing suite table.

## 2. Architecture and integration

```
shared/room-templates.mjs     five defaults, suite-type mapping, validation
shared/room-permissions.mjs   owner / editor / staff / viewer, one rule set
server/suiteRooms.mjs         template apply + reset, grants, revision-checked write
server/db.mjs                 suite_template_id, layout_revision, suite_editor_grants
server/worlds.mjs             suite payload carries templateId + layoutRevision,
                              saveSuite refuses a stale expectedRevision
server/index.mjs              /api/suite/templates, /access, /template,
                              /reset-template, /editors; save broadcasts room state
server/realtime.mjs           owner OR authorized editor may publish; new
                              broadcastRoomState() for HTTP saves
src/App.tsx                   template presets, local preview, undoable reset
src/hud/BuildPanel.tsx        template list + "Reset to default: <name>"
src/net/api.ts                typed template, access and editor calls
```

The flow: **pick template → editable copy in the room → save → gateway/HTTP
persist → occupants receive the accepted revision**.

## 3. Room template inventory

| Template | Suite types | Items | Character |
| --- | --- | --- | --- |
| `studio` | Loft Studio | 17 | bed + bench, wardrobe, work desk, reading corner, south sofa |
| `one_bed` | Garden Deluxe | 19 | sleeping zone, north work run, lounge and dining pair |
| `two_bed` | Atrium Grand | 23 | two beds, shared lounge, dining pair, high table |
| `signature_suite` | Corner Signature, Terrace Suite | 28 | full lounge, banquet dining, bar, east work bay |
| `penthouse` | Sky Penthouse | 30 | lounge, dining for four, private bar, work corner |

Every template:

- uses only shipped catalog ids and suite paint/finish styles;
- keeps the bathroom, closet, suite door and bathroom door clear, keeps both
  doors reachable and leaves no floating furniture (`roomLayoutCheck`);
- mounts prints, mirrors, sconces, string lights and the TV on real walls;
  those pieces hide with their wall in ISO view.

## 4. Furniture placement design

Existing controls are unchanged: select, move (drag/arrow), rotate, place,
remove, add from inventory, preview ghost, confirm, undo, redo. The templates
are just furniture. Wall pieces keep `wall: north|south|east|west` and are
hidden each frame by the wall cutaway (`RoomViewport.tsx`), so a print cannot
float after its wall disappears. Furniture keeps world coordinates while walls
fade; no piece is re-parented.

## 5. Database persistence

- Layout: `suites.items_json`, `surfaces_json`, `mood` (existing columns).
- `suites.suite_template_id`: the assigned default template.
- `suites.layout_revision`: incremented on every accepted write.
- `suite_editor_grants(suite_id, user_id, granted_by, created_at)`: authorized
  editors.
- Neon mirror: `migrations/0021_room_customization.sql`.

Loading is automatic: the client already loads `session.suite` on sign-in, and
the room renders those items. Reload, logout and a different device all read
the same row. Nothing resets a customized room automatically.

## 6. Multiplayer synchronization

- Live changes: client → `room` message → gateway → `writeSuiteState` →
  `{t:'room', action:'state', revision}` to occupants of that room only.
- HTTP saves and template resets broadcast through `broadcastRoomState`, so the
  same account on another device, and anyone standing in the room, converge
  without a reconnect.
- Conflicts: writes may carry `expectedRevision`. A stale value is refused with
  `409 room_revision_conflict` and the current revision; nothing is overwritten.
- Rooms are independent: the broadcast targets `member.room === roomNumber` and
  `location` room/resident_room only.

## 7. Permissions

| Role | Edit furniture | Reset to template | Grants |
| --- | --- | --- | --- |
| Owner | yes | yes | yes |
| Authorized editor | yes | no | no |
| Staff | yes | yes | no |
| Visitor | no | no | no |

Both the HTTP route and the socket use `canEditSuiteRoom`. The template reset
route re-checks `canReset`. Public venues remain staff-only in the existing
Meridian studio. Refusals are identical on client and server
(`shared/room-permissions.mjs`).

## 8. Implementation summary

Added the five templates with suite-type defaults; template assignment and
reset endpoints; a role resolver; editor grants; revision-checked writes;
cross-device broadcast; the template list and reset button in the build panel.

## 9. Test results (run locally on this branch)

Commands and results:

- `node --test server/test/room-templates.test.mjs` — **11/11 pass**: five
  templates, every suite type mapped, template output accepted by the real
  validator, assignment, custom layout survival, owner/editor/viewer rules,
  grants and revoke, reset-to-default, two independent rooms, stale revision
  409.
- `node --test server/test/room-template-layout.test.mjs` — **1/1 pass**: all
  five templates pass the shipping `validateRoomLayout` against the real suite
  shell (bathroom, closet, both doorways, circulation).
- `node --test server/test/api.test.mjs server/test/guest-room-layout.test.mjs
  server/test/guest-layout.test.mjs server/test/creator-room-sync.test.mjs` —
  **48/48 pass**, including "the owner publishes a live suite layout and the
  visitor receives it" and "a visitor cannot publish another player's suite
  layout".
- `npm run lint` (`tsc --noEmit`) — pass.
- `npm run build` — pass.

Live API evidence against `npm run server`:

- registered account: suite `402`, 20 starter items, revision 0;
- `POST /api/suite/template {templateId:'penthouse'}` → 30 items, revision 1;
- reload → 30 items, `templateId: penthouse`; custom save → 1 item, revision 2;
  `POST /api/suite/reset-template` → 30 items again;
- stale `expectedRevision` → **409** `room_revision_conflict`, current revision
  reported.

Browser evidence (logged-in account, `npm run dev` + `npm run server`):

- `artifacts/room-templates-desktop.png` — build panel, Themes tab, five
  templates and "Reset to default: Penthouse"; studio layout live in ISO view
  with the near walls cut away, no ceiling, wall prints on the east wall.
- `artifacts/room-templates-360.png` — the same panel at 360 × 800.
- Applying Studio changed the room to 17 items; Undo returned it to 30; Done
  saved it (17 items persisted, 3 wall-mounted, revision 10).

## 10. Files changed and remaining blockers

Added:

- `shared/room-templates.mjs`
- `shared/room-permissions.mjs`
- `server/suiteRooms.mjs`
- `server/test/room-templates.test.mjs`
- `server/test/room-template-layout.test.mjs`
- `migrations/0021_room_customization.sql`
- `docs/ROOM-CUSTOMIZATION.md`

Changed:

- `server/db.mjs`
- `server/worlds.mjs`
- `server/realtime.mjs`
- `server/index.mjs`
- `src/App.tsx`
- `src/hud/BuildPanel.tsx`
- `src/hud/types.ts`
- `src/net/api.ts`

Remaining blockers / not done:

1. **Grant UI**: the owner can grant and revoke editors through
   `/api/suite/editors`, but there is no panel for it yet. Server-side
   enforcement is complete.
2. **Socket editor test**: editor rights are unit-tested and enforced by the
   same function the socket calls, but no two-socket editor-grant test exists.
3. **360 px chrome**: at 360 px the build sheet renders all five templates and
   scrolls, but the existing minimap/HUD overlays still cover parts of the
   panel header. That is a pre-existing HUD stacking issue, not part of this
   change.
4. **New-account furnishing**: sign-up still seeds the original starter room.
   The suite-type template becomes a room's default on reset or assignment;
   changing the sign-up seed would break the existing acceptance assertion and
   was left as a product decision.
5. **Meridian venues** keep the separate staff-only design studio; unifying the
   two furniture stores is a larger architecture change and was explicitly out
   of scope.
