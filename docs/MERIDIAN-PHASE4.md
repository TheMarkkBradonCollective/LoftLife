# Meridian Phase 4 — design studio access and original assets

Phase 3 gave Meridian a working design studio and real shell multiplayer.
Phase 4 makes the studio a management workspace that staff can reach from the
building, and adds an original asset library with upload, versioning, reuse and
safe references.

Nothing in Phase 2 or 3 was replaced. Room designs still use the same
`meridian_room_designs` and `meridian_room_design_revisions` tables, the same
`shared/meridian-room-design.mjs` validation and the same shell geometry units.

## 1. Entry point and access

- Staff see a **Meridian Studio** button in the building HUD. It opens from any
  Meridian location, not only Suite 402. The button is not rendered for normal
  players or guests.
- The studio is a full workspace with **Return to world**, and the camera and
  room restore through the existing Phase 3 close path.
- Access uses the existing staff permission model: a role needs
  `manage_public_spaces` to open the studio and `manage_approved_assets` to
  change the library. The legacy Node account roles `admin` and `staff` map to
  founder and management.
- The Node API re-checks every request. Hiding the button is convenience, not
  authority. Guests get 401/403; players get 403.
- An owner can still publish their own suite through the existing design API.
  The studio itself is staff-only, as this phase requested.

## 2. Workspace

`src/components/MeridianDesignEditor.tsx` is now a workspace, not a narrow
side panel:

- **Header** — Return to world, room name, category, revision, live occupancy,
  last edit, role and Room dashboard.
- **Left rail** — floors B1, L1, L2 as collapsible groups, room search and every
  editable plan room with type and revision.
- **Centre** — the live 3D room from the Phase 3 studio bridge. The player and
  the room's own walls are hidden while editing; the building stays loaded.
- **Right panel** — Assets, Contents, Finishes, Lighting, History, the properties
  for the selected piece and Publish/Reset.
- **Mobile** — the panel is full width with a show/hide control and the room
  selector; browsing, previewing and basic edits work, but precision dragging is
  not claimed to be equal to desktop.

## 3. Original asset library

The library is in `src/components/MeridianAssetLibrary.tsx` with the server
authority in `server/meridianAssets.mjs`. An asset has:

- name, category, tags, collection, description and availability;
- a generated PNG thumbnail and a live 3D preview (drag to rotate, scroll to
  zoom);
- the dimensions the server read from the model;
- an asset id and immutable versions with size, hash, triangle count and dates;
- a count and list of the rooms that use it.

Base categories cover furniture, sofas and chairs, tables and counters, beds and
bedroom furniture, lighting, wall decorations, artwork, plants, appliances,
retail fixtures, decorative objects, architectural details, flooring and wall
materials. Management can create custom categories, rename assets, preview,
archive, restore, duplicate and organise by collection. Search, category, tag
and collection filters use the same endpoint.

## 4. Import workflow

1. Staff choose a `.glb` or a `.gltf` with embedded resources (one file).
2. The browser reads the file, renders a real 3D thumbnail and shows the size.
3. The server validates the file again, independently:
   - GLB magic, version 2, declared length and every chunk;
   - readable glTF JSON and at least one mesh with a POSITION accessor;
   - POSITION bounds present and non-zero;
   - no external buffers or images;
   - no Draco or meshopt compression and no unknown required extension;
   - limits: 12 MB, 40 m, 300k triangles, 4000 nodes/primitives;
   - PNG thumbnail signature, size and dimensions.
4. Dimensions are read from the model, never trusted from the browser.
5. The original bytes are stored as `source.glb`/`source.gltf`. A separate
   `model.glb` is written for runtime use.
6. The runtime pass writes a compact GLB and removes cameras and `extras`. It
   does **not** decimate geometry or resize textures; oversized models are
   refused instead.
7. SHA-256 deduplicates uploads: the same file returns the existing asset
   instead of storing a second copy.
8. Unsupported, corrupted, external, compressed and oversized files are refused
   with the reason, and a failed import leaves no row and no files.

## 5. Storage

The repository was inspected before choosing a store:

- accounts and room designs already use Node SQLite (`server/db.mjs`);
- server-owned media already lives under `LOFTLIFE_DATA_DIR`;
- the shipped catalog is uploaded to Cloudflare R2 by
  `scripts/upload-catalog-r2.mjs`, which needs `CATALOG_R2_BUCKET` and a
  Cloudflare token;
- Neon is used by the edge account/catalog seed path.

No new service was added. Asset metadata and versions are new tables in the
existing SQLite database; files are under
`LOFTLIFE_DATA_DIR/meridian-assets/<asset>/v<n>/`. The R2 catalog path is
untouched. Uploading user files to R2 is not implemented because the bucket and
token are not configured in this environment; the API route that serves files
is the seam where an R2-backed store can be added later.

## 6. Placement, reuse and versioning

A placement is stored in the existing `placements` array:

```json
{
  "uid": "p1", "assetId": "ast_...", "assetVersion": 3,
  "w": 2.03, "d": 1.07, "h": 0.83,
  "x": 28, "z": -12, "yaw": 0, "scale": 1
}
```

- `w`, `d` and `h` are overwritten by the server from the pinned version.
- The shared validator checks the rotated footprint against `shellVolume()`
  with the same 5 cm wall clearance as Phase 3.
- Publishing one room never touches a neighbour. The renderer still builds one
  decor group and one blocker list per shell.
- The renderer loads one model per asset version and clones it for each
  placement; room disposal skips the shared asset geometry.
- A published room pins its version. Uploading version 2 changes only the
  version used by *new* placements. A room keeps version 1 until someone presses
  **Use newest** for a piece and publishes that room again.
- The same asset can be placed in the lobby, a suite and the rooftop lounge.
  The rooftop uses the same design record even though its geometry is bespoke.

## 7. Room management dashboard

`GET /api/meridian/rooms` returns ten floors, every room's id, name, type,
capacity, access, published revision, last edit, live occupancy and whether the
studio can preview it. The dashboard (`MeridianRoomDashboard.tsx`) shows the
totals, floor tabs, search, "only rooms I can edit" and an Open action that
selects the room in the studio. Occupancy is the gateway's live count, so a
disconnected player leaves no stale number.

## 8. API added in this phase

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/meridian/assets` | studio staff |
| GET | `/api/meridian/assets/:id` | studio staff |
| POST | `/api/meridian/assets` | asset manager |
| POST | `/api/meridian/assets/:id/versions` | asset manager |
| PATCH | `/api/meridian/assets/:id` | asset manager |
| POST | `/api/meridian/assets/:id/duplicate` | asset manager |
| DELETE | `/api/meridian/assets/:id` | asset manager, refused while referenced |
| GET | `/api/meridian/assets/:id/usage` | studio staff |
| GET | `/api/meridian/assets/:id/model` | public, immutable |
| GET | `/api/meridian/assets/:id/preview` | public |
| GET | `/api/meridian/assets/:id/source` | studio staff |
| GET | `/api/meridian/asset-categories` | studio staff |
| POST | `/api/meridian/asset-categories` | asset manager |
| GET | `/api/meridian/rooms` | studio staff |

## 9. Tests and gates

New file `server/test/meridian-assets.test.mjs` has 14 tests against a real API
and a real SQLite file:

- GLB upload, dimensions and stored files;
- runtime copy has no cameras or extras; source is staff-only;
- embedded `.gltf` conversion;
- corrupt, external, compressed, empty, wrong-format and bad-thumbnail refusal;
- duplicate upload;
- guest and player refusal;
- one asset placed in two rooms with the neighbour unchanged;
- out-of-bounds refusal;
- new version does not change a published room, explicit repin does;
- archive keeps references, delete is blocked, duplicate/delete work;
- search, tags, collections and custom categories;
- dashboard floor data, capacity and occupancy;
- public model and preview routes.

Results in this workspace:

- `npx tsc --noEmit`: 0 errors.
- `npm run build`: success.
- `npm test`: **618 pass, 0 fail, 3 suites**.
- `check:meridian`: pass.
- `check:meridian-shells`: pass.
- `check:docs`: pass.

## 10. Verified live

With a fresh API (`LOFTLIFE_DATA_DIR=/tmp/ll-phase4`, port 8899) and the Vite
preview host:

- the staff account saw the Meridian Studio button and opened the workspace;
- Lobby Bar & Coffee was selected automatically (no Suite 402 step);
- two uploaded assets appeared with thumbnails, sizes, categories, collections
  and usage counts;
- the Atrium Coffee Table was placed in Lobby Bar, shown in the 3D room with its
  selection outline, and published as revision 1;
- the API stored `assetId`, `assetVersion` and the server-read dimensions;
- another room (B1 Marketplace Promenade) already used the same asset, so the
  library showed "2 rooms";
- the 3D asset preview loaded the real GLB with its triangle count;
- the room dashboard showed all ten floors, 483 rooms, Lobby Bar revision 1 and
  live occupancy.

Screenshots:

- [Studio and asset library](screenshots/meridian-phase4-studio.png)
- [3D asset preview](screenshots/meridian-phase4-asset-preview.png)
- [Room management dashboard](screenshots/meridian-phase4-room-dashboard.png)

## 11. Incomplete and not verified

- **No Android, iOS or desktop client** was available in this workspace. No
  cross-device asset workflow or multiplayer test was run.
- **No two-browser walk test.** Occupancy values come from the real gateway
  test suite, not from two avatars walking between rooms in this phase.
- **Precision dragging with a real pointer** was not exercised in this session;
  placement used the library button and sliders. The drag path is the Phase 3
  path plus asset dimensions, covered by the boundary tests.
- **The original file is not uploaded to R2.** The Cloudflare bucket token is
  not present. Files use the existing server data directory.
- **No mesh decimation or texture resizing.** The runtime copy is compact and
  strips cameras/extras; the import limits reject heavy files.
- **Only single-file `.gltf`** is accepted. External `.bin` and texture folders
  must be exported as one `.glb`.
- **Thumbnails are made in the browser.** If WebGL is unavailable, the upload
  still works and the library shows a neutral placeholder icon.
- **Suites and the rooftop are not previewed in the studio.** Suites keep the
  existing room editor; rooftop geometry is bespoke. Both still resolve asset
  placements in published designs.
- **Room dashboard "Open"** for a suite shows a clear message instead of opening
  the suite editor, which lives in the suite itself.
- The built-in catalogue is still shown beside the library; replacing the
  theme's own furniture remains the Phase 2/3 limitation.

## 12. Phase 4.1 import verification

A real browser upload was run through **Import asset** with a 39 KB GLB desk
chair. The dialog generated a 360 × 260 PNG thumbnail from the model, the server
stored the original and a separate runtime copy, and the asset appeared in the
library after a page reload. The same asset was placed, moved, rotated, scaled
and published in Lobby Bar & Coffee (revision 2), then reused in Meridian Lounge
(revision 1). Version 3 was published and only Lobby Bar was moved to it with
**Use newest**; Meridian Lounge stayed on v2. Restoring revision 2 created
revision 4 with the v2 placement. Deleting the referenced asset returned 409.

Accepted limits:

| Limit | Value |
| --- | --- |
| File size | 12 MB |
| Largest model side | 40 m |
| Smallest model side | 0.02 m |
| Nodes / primitives | 4,000 each |
| Triangles | 300,000 |
| Formats | `.glb`, or `.gltf` with embedded buffer and textures |
| Required extensions | Standard material extensions such as unlit, clearcoat, transmission and texture transform; Draco and meshopt are rejected |

Rejected with a clear message: corrupted GLB, invalid JSON, no mesh, Draco
compression, files over 12 MB. A duplicate file returns the existing asset
instead of storing a second copy.

**Size fix:** the server used to read raw accessor bounds and ignored node
translation/rotation/scale. The desk chair was stored as 0.48 × 0.44 × 0.42 m
instead of 0.34 × 0.31 × 0.61 m. `parseGlb` now measures the placed scene graph;
a regression test covers a translated child node.

Screenshots:

- [Import dialog with generated thumbnail](screenshots/meridian-phase4-import.png)
- [Library after reload](screenshots/meridian-phase4-library-v2.png)
- [3D asset preview](screenshots/meridian-phase4-3d-preview.png)
- [Published placement](screenshots/meridian-phase4-lobby-published.png)
