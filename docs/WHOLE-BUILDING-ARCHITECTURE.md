# Whole-building architecture and integration plan

**Status:** plan and verification. No building geometry, shell, transition, lift or persistence code
was changed by this document. Nothing is deployed.

**Date:** 10 December 2026 · **Branch:** `freebuff/0a08eb29ea27275ef8e8e597`

**Companion documents:** the audit that established the baseline is
[`WHOLE-BUILDING-AUDIT-2026-12-09.md`](WHOLE-BUILDING-AUDIT-2026-12-09.md); the lift module is
[`../scripts/elevators/README.md`](../scripts/elevators/README.md); the room-shell registry is
[`MERIDIAN-SHELLS.md`](MERIDIAN-SHELLS.md).

> **Source documents still missing.** The original QA PDF and the Meridian blueprint were not
> supplied for this plan either. Every "named space" statement below compares the brief against
> `shared/resort-architecture.mjs`. The naming reconciliation is therefore **incomplete until those
> two files are provided**; §7 says exactly which rows depend on them.

---

## 1. Confirmations before editing

| Item | Answer |
| --- | --- |
| Active branch | `freebuff/0a08eb29ea27275ef8e8e597` (no merge to `main`, no deploy) |
| `plan.md` | `/workspace/chats/0a08eb29ea27275ef8e8e597/plan.md` (313 lines before this edit) |
| `README.md` | `/workspace/chats/0a08eb29ea27275ef8e8e597/README.md` (352 lines before this edit) |
| Relevant content already in `plan.md` | §2 design rules, §3 pillars B (interactions) and E (suites, hotel journey), §5 foundation, §6 P1–P2, §8 decisions that must not be guessed, §10 delivery table |
| Relevant content already in `README.md` | the Meridian bullet (483 shells, 281 suites), the online systems list, "Not implemented yet", the documentation map |
| Sections updated rather than duplicated | `plan.md` gains **§11** and two pillar cross-references; `README.md` gains one architecture subsection, one documentation link and two lines in "Not implemented yet" |

The project documentation gate (`npm run check:docs`) requires `README.md` to state the building
name, `281 suites`, `ten-level`, `Yuanzi` and `Tongbao`, and `plan.md` to state `281` and
`ten-level`. Both edits keep those facts.

---

## 2. Existing systems and the integration map

No capability below needs a new framework. Each row names the system that already owns the data, the
exact integration point, and the smallest change that connects the two.

| Capability | Existing owner | Integration point | Change required |
| --- | --- | --- | --- |
| Shell identity, capacity, access, exits | `shared/meridian-shells.mjs` | `SHELLS`, `shellById`, `resolveShellEntry` | Add lift shells (`level: null`), one hallway shell per residential floor, one open L1/L2 shell; keep all other ids |
| Presence fence | `shared/presence.mjs` `isSameScene()` | called by visibility, chat, voice, seats | None |
| Transition authority | `server/realtime.mjs:768-831` `applyShell`; `src/cloudflare/realtime.ts` | `{ t: 'shell' }` and the 10 Hz pose | Add `doorId`/`fromShell`; persist the entry door per connection |
| Entry/exit spawn | none | *new data on the shell transition* | Door-derived inside/outside points per shell door |
| Door identity and locks | `shared/doors.mjs`, `shared/door-interaction.mjs` | `shellForDoor()`, `doorDefinitionForId()` | Extend `DOOR_KINDS`/door ids to all 483 rooms, not just suites and seven lobby doors |
| Room geometry loading | `src/game/resort/shellGeometry.ts` `setFocus()` / `isolate()` | `RoomViewport` shell resolution | Load the entered shell's unit directly instead of a 36 m radius set |
| Room design persistence | `server/meridianDesigns.mjs`, tables `meridian_room_designs` + `_revisions` | REST `/api/meridian/designs/:shellId` | None; this is the layout store to reuse |
| Suite decoration persistence | `server/worlds.mjs` `saveSuite()`; table `suites.items_json` | `PUT /api/suite`, `{ t: 'room' }` | Map the legacy suite onto its shell layout; do not add a third store |
| World decoration persistence | `server/worlds.mjs` `saveWorldState()`; `worlds.items_json` | `PUT /api/worlds/:id/state` | None; player worlds stay their own product |
| Furniture catalogue and dimensions | `shared/catalog/expansion.mjs`, `shared/meridian-furniture-catalogue.mjs`, `src/game/furniture.ts` | one catalogue id space | None |
| Placement rules | client: `src/game/gridMath.ts` (footprint, navigation, doorway), server: `shared/meridian-room-design.mjs` `validatePlacements()` | design publish | Add server-side overlap and door-clearance checks |
| Permissions | `shellCanEnter()`, `canEditShellDesign()`, `canEditWorld()`, `canManageDoor()` | server calls only | Extend the matrix to templates and layouts (§10) |
| Lift simulation | `scripts/elevators/` (34 tests) | not wired | Register shells; run one system per instance (§5) |
| Camera and occlusion | `RoomViewport` occlusion registry, `cutawayAroundSubject`, `shared/room-walls.mjs` | per interior | Verify §9 rules; add far-shell culling test |

---

## 3. Door transitions

### 3.1 What exists

- `shared/doors.mjs` owns door state (`open`, `locked`, grants, revisions) and interaction range.
- `shared/door-interaction.mjs` maps a door id to a location change for suites and seven lobby doors.
- The client resolves its shell from its pose every 100 ms (`src/App.tsx:1116-1140`), so a room is
  entered by walking into its rectangle, not by using its door.
- `shellForDoor()` already maps `suite-entry:NNN` and `lobby:*` to shells.

### 3.2 Target protocol

A transition becomes an explicit request that names the door:

```js
// client → gateway
{ t: 'shell', shell: 'meridian.l1.grand-restaurant', doorId: 'door:meridian.l1.grand-restaurant:0', from: 'meridian.l1.arrival-hall' }

// gateway → player (accepted)
{ t: 'shell_state', shell, doorId, fromShell, spawn: { x, z, yaw }, count, capacity, exits }
```

The gateway stores `player.entry = { doorId, fromShell }` for the connection. The exit request uses
the stored door, so the return point cannot be chosen by the client:

```js
{ t: 'shell', shell: 'meridian.l1.arrival-hall', doorId: <stored>, exit: true }
```

### 3.3 Rules

1. **Doors closed by default.** A transition needs an open, unlocked door the actor may pass
   (`canPassDoor`). A closed door returns `door_closed`; a locked door returns `door_locked`.
2. **One door, one connection.** Each door record names `{ shellId, fromShell, inside: {x,z,yaw},
   outside: {x,z,yaw} }`, derived from the wall geometry, not from a literal table. `fromShell` is the
   public room or hall the door opens from.
3. **Spawn just inside / just outside that door.** The accepted transition uses the door's own points.
   There is no default spawn on entry or exit.
4. **Multi-door rooms.** A room may own several doors (`doors: [d0, d1]`). The connection stores the
   exact one used; exit uses it. A room with doors on two different hallways returns to the right one.
5. **Refusals keep the previous shell.** Access, capacity and door state are resolved before commit,
   exactly as `applyShell()` does today.
6. **Disconnect cleanup.** `player.entry` dies with the connection. No stored door survives a
   reconnect, so a re-entry cannot reuse another player's door.
7. **Staff doors.** Back-of-house, service and kitchen doors keep `staff` access; the door is the
   permission check, the shell access mode is the second check.

### 3.4 Files to change

| File | Change |
| --- | --- |
| `shared/doors.mjs` | door ids for every shell door; `doorTransition()` returns `{shellId, fromShell, inside, outside}` |
| `shared/meridian-shells.mjs` | `doors: []` on each shell; `shellDoors(shellId)`; `entrySpawnFor(shellId, doorId)` |
| `server/realtime.mjs`, `src/cloudflare/realtime.ts` | validate `doorId`, store `player.entry`, use its spawn, clear on close |
| `src/net/realtime.ts`, `src/session.tsx` | typed transition with door, stored entry, exit helper |
| `src/App.tsx` | tap-to-enter calls `session.enterShell(shellId, doorId)`; remove the fixed scene spawn |
| `src/components/RoomViewport.tsx` | place the avatar at the transition spawn; do not re-place on the next pose |
| `shared/presence.mjs` | nothing (the shell fence already isolates) |

### 3.5 Migration order

1. Suite doors (already mapped) → prove inside/outside spawn and return door.
2. Seven lobby doors → prove a multi-door building entrance.
3. All venue doors on B1, L1, L2, L9.
4. Residential amenity and hallway doors.
5. Delete the legacy location-scene spawn table.

---

## 4. Independent room visibility

What is true today:

- Presence, local chat, proximity voice and seat occupancy are fenced by `isSameScene()`, which
  compares shells when either record has one (`shared/presence.mjs`).
- The renderer can isolate one room's geometry and hide sibling rooms plus shared concourse geometry
  (`src/game/resort/shellGeometry.ts:283` `isolate()`, used by `RoomViewport` at 6162 and 6700).
- A player who enters a shop or suite is therefore alone with that room's occupants **if** the client
  isolates the shell and the server reports the right shell.

What is missing for the brief's "entire visible environment" rule:

1. Isolation is currently chosen from the resolved shell, not from the door transition; a player who
   is mid-transition can see the hall for a frame or two.
2. Shared structure (plates, perimeter, ceilings, concourse props) stays attached to the level and is
   only hidden child-by-child; a room whose geometry unit includes a shared wall can still show that
   wall's neighbours.
3. There is no per-shell "far shell" culling rule. The radius plan (`planShellLoading`) loads several
   rooms at once, which is right for walking a floor and wrong for an isolated interior.

**Plan:** when `player.entry` exists, the client enters *shell mode*: load that shell's unit only,
keep its own ground-picking plane, and hide the level's shared groups. Leaving restores the public
room and its radius loading. The camera is clamped inside the shell's rectangle. This is a client
change; the server already gives the right answer.

---

## 5. Elevator integration

The module is complete and tested in isolation. Integration is a separate, reviewable change.

### 5.1 Registry

- Add `meridian.lift.<bank>-<unit>` ids and `vertical: true`, `level: null`, `levels: [...]` to
  `shared/meridian-shells.mjs`.
- `SHELL_ID_RE` accepts the `lift` tag; `coveredByPlates()` and `shellAt()` skip vertical shells.
- Lift shells join `routeBetween()` through their exits, so each served level's arrival room is a
  neighbour.
- The gate count changes from 483 to 493 (ten cars). `docs/MERIDIAN-SHELLS.md` and
  `server/test/meridian-shells.test.mjs:87` must be updated in the same change.

### 5.2 Authority

- One `createElevatorSystem({ cars })` per instance, beside `instances`, in `server/realtime.mjs` and
  in `src/cloudflare/realtime.ts`.
- `step(dtMs)` runs on the existing tick (the gateway already has one) and broadcasts
  `{ t: 'elevator_state', elevatorId, ...snapshot }` to connections whose shell is that car.
- Entry: the player taps the open doors → `canEnterShell()` → `enter()` → shell transition to
  `car.shellId` with `car.insideSpawn`.
- Exit: tap the doors → `exit()` → shell transition to the floor's arrival shell with
  `car.spawns[floor]`.
- Disconnect: remove the connection from `passengers` in the same cleanup path that removes it from
  `instance.members`. The lift module exposes the callback hook; the gateway owns the call.
- Capacity is enforced inside `enter()` (`elevator_full`), so a modified client cannot bypass it.
  Occupancy is derived from the passenger list, never a client count.

### 5.3 Client

- Delete the 850 ms `setTimeout` teleport in `src/components/ElevatorPanelModal.tsx`.
- Draw the landing plate from `callPanelView()` on tap, the inside plate from `floorPanelView()` on
  tap, and the above-door indicator from `indicatorView()`. All three carry `autoCloseMs`.
- Build the cab interior from `hardwareSpec(car)` and the bank's door wall from `CORES`, not a
  literal table.

### 5.4 Tests that must exist before "integrated" is claimed

Two real sockets: one calls from L1, rides to L4 with a second passenger, both see the same floor,
door and queue; a third is refused at capacity; the second disconnects mid-ride and the occupancy
drops; both exit into the L4 arrival shell at the car's own door point. The 34 module tests do not
cover any of that.

---

## 6. Floor-by-floor inventory

Counts come from `shellSummary()`; names from `LEVELS[*].spaces`. 467 shells, 281 suites.

### B1 — Marketplace · 50 shells

Circulation: Marketplace Promenade (arrival), Fashion Row Concourse, Beauty Row Concourse, Home &
Living Promenade, Promenade Link, Service Corridor, Metro Concourse. Rooms: Atelier Row, Denim
House, Footwear Hall, Accessories Gallery, Tailoring & Alterations, Preview & Fitting, four
boutiques, Fashion Lounge, Design Studio, Prow Salon, Hair Salon, Barber, Makeup Atelier, Style
Studio, Beauty Retail, Beauty Waiting, Nail Studio, Fragrance Hall, Treatment Rooms, Prow Beauty
Lounge, Marketplace Food Hall, Arcade & Social, Arcade Bar, Convenience, Specialty Retail, Rotating
Vendor Hall, Furniture Showroom, Living & Bedroom Hall, Interior Design Showroom, Lighting Atelier,
Metro News & Goods, Metro Sundries. Service: two stockrooms, kitchen, restrooms, storage, staff,
maintenance, loading dock.

### L1 — Grand Lobby, Retail & Dining · 53 shells

**Target:** one open Grand Lobby shell instead of eleven circulation shells.
Present today: Covered Arrival Porch, Grand Arrival Hall (arrival, capacity 120), Meridian Atrium
(90), Atrium Lift Lobby, Fashion Hall, Fashion Cross Gallery, Dining Hall, Dining Cross Gallery,
Service Concourse, Back of House Corridor, Spa & Wellness Lobby.
Open-room contents that must stay in the lobby shell: reception, concierge, directory and guest
services, Meridian Lounge, Lobby Bar & Coffee, Family & Quiet Room, dining and gathering areas,
grand stairs to L2.
Rooms that stay enclosed shells: Meridian Grand Restaurant, Dining Lounge, Atrium Café, Food Hall,
Dining Bar, Terrace Dining, Prow Dining Room, Main Clothing Showroom, Shoe Salon, Accessories Hall,
Loft Boutique, Gift Atelier, Specialty Shops, Display Gallery, Prow Showcase, Assembly & Event Hall,
Spa Treatment Rooms, Spa Relaxation Lounge. Service: kitchens, stockrooms, luggage, security,
management, operations, maintenance, restrooms, storage, four locker rooms.

### L2 — Casino & Entertainment · 29 shells

**Target:** one open Entertainment Lobby shell; venues behind their doors.
Present: Gaming Promenade, Gaming Cross Gallery, Gaming Hall Arrival, Nightlife Promenade, Nightlife
Cross Gallery, and the atrium void.
Rooms: Gaming Hall (capacity 100), Players Club Reception, High-Limit Salon (80), Private Salon 1
and 2, VIP Lounge, Arcade & Competition Hall, Competition Arena (80), Game Lounge, Meridian
Nightclub (120), Live Music Venue (110), DJ Stage & Dance Floor, Nightlife Lounge, Nightlife Bar,
Event Space (120). Service: cashier and cage, cage office, operations, storage, offices, restrooms.

### L3–L8 — Residences · 55 shells each

Each level: 47 suites (46 on L7, where slot 9 is housekeeping), 5 circulation shells (spine, rear
gallery, three lift lobbies), 3 amenity/service rooms (4 on L7).

| Level | Amenities present |
| --- | --- |
| L3 | Winter Garden Lounge, Garden Terrace, Ice & Vending |
| L4 | Reading Library, Study Rooms, Ice & Vending |
| L5 | Residents Fitness Studio, Wellness & Sauna, Ice & Vending |
| L6 | Sky Terrace, Terrace Lounge, Ice & Vending |
| L7 | Residents Kitchen & Dining, Larder & Housekeeping Store, Ice & Vending, Housekeeping & Linen |
| L8 | Club Lounge, Private Dining, Ice & Vending |

**Target:** one shell per floor for the rectangle hallway loop plus central space; suites and
amenities open onto it; lifts in the centre; no stairwell. Today the floor is a 176 × 8.4 m spine
plus an 8.4 × 43 m rear gallery, its five circulation shells, and a stairwell
(`gallery-N-stairs`, `shared/stairs.mjs`).

### R — Roof · 5 shells

**Built 10 December 2026 (Assignment 5).** The Roof is its own level above the Residences: one
124 m × 124 m square plate, reached by Bank A only. The pool, the bar and the large lounge are one
shared shell (`meridian.l9.roof`, capacity 140) so all roof players are in one scene; the four
enclosed service rooms are separate shells. The named zones (arrival, pool, four decks, cabanas,
lounge, sky lounge, viewing terrace, dining, event deck, garden) stay in the plan for the map and
the directory. See [ROOFTOP.md](ROOFTOP.md).

### Footprint

Envelope 212 × 144 m with nine B1 plates and seven L1 plates (`BUILDING_BOUNDS`, `levelPlates()`);
the exterior mesh is still 112.2 × 23.4 m (audit M1). The plan is long and irregular; the rendered
building is not yet.

---

## 7. Naming reconciliation

Statuses: **correct** = exists with the brief's name; **renamed** = exists under another name;
**missing** = no space, no shell; **conflict** = the brief cannot be satisfied by the current plan.

| Brief item | Status | Current name / id | Action |
| --- | --- | --- | --- |
| Grand Arrival Hall, Atrium, Reception, Concierge, Guest Services, Lounge, Lobby Bar / Coffee, Grand Restaurant, Dining Lounge, Atrium Café, Food Hall, Dining Bar, Terrace Dining, Assembly / Event Hall | correct | as named (directory → "Directory & Guest Services", "Lobby Bar & Coffee", "Assembly & Event Hall") | none |
| Fashion Hall, Clothing Showroom, Shoe Salon, Accessories Hall, Loft Boutique | correct | `retail-hall`, `retail-showroom`, `retail-shoes`, `retail-accessories`, `retail-boutique` | none |
| Gift Shop | **renamed** | Gift Atelier (`retail-gifts`) | rename the label to "Gift Shop" or get sign-off |
| Spa Reception / Treatment Rooms / Relaxation Lounge | correct | Spa & Wellness Lobby, Spa Treatment Rooms, Spa Relaxation Lounge | none |
| Gaming Hall, Players Club, High-Limit Social Lounge, Arcade Hall, Competition Arena, Game Lounge, Nightclub, DJ Stage / Dance Floor, Live Music Venue, Nightlife Lounge, Event Space, VIP Lounge | correct | as named (High-Limit Salon, Arcade & Competition Hall) | none |
| Private Gaming Salons | correct | Private Salon 1 and 2 | none |
| Social Bar | **renamed** | Nightlife Bar (`ent-bar`) | rename or sign off |
| Private Social Lounge | **missing** | — | add a shell or confirm VIP Lounge replaces it |
| Pool Arrival | **renamed** | Lift & Stair Arrival (`roof-arrival`) | rename the label |
| Main Sky Pool, pool decks, Private Cabanas, Skyline Pool Bar, Sky Lounge, Social Lounge, Viewing Terrace, Rooftop Dining, Event Deck, Sky Garden, Changing Rooms, Restrooms | correct | as named | none |
| B1 Promenade, Fashion Row, Footwear, Accessories, Tailoring, Beauty Salon, Barber, Makeup, Nail, Fragrance / Beauty Lounge, Food Hall, Arcade, Specialty Retail, Convenience Store, Rotating Vendor Hall, Furniture Showroom, Interior Design Showroom, Lighting Showroom, Metro Concourse | correct | as named | none |
| L3–L8 amenity list (Winter Garden / Garden Terrace, Reading Library / Study Lounge, Fitness Studio / Wellness Suite, Sky Terrace / Terrace Lounge, Residents Kitchen / Shared Dining, Club Lounge / Private Dining) | correct | as named | none |
| Convention Centre (2,800 m² hall, A/B/C division, 4 breakouts, 2 boardrooms) | **missing** | — | needs a plan decision: no plate of that size exists free on L1/L2 |
| Theatre (600: 420 stalls + 180 balcony) | **missing** | — | needs a raised volume; the brief puts it above L2 |
| Cinema, Bowling, Karaoke, Esports, Coworking, Ballroom, Chapel | **missing** | — | each needs a rectangle and a shell |
| Gym (L2 list in the brief) | **conflict** | Residents Fitness Studio on L5 only | decide: L2 gym plus L5 studio, or one |
| Gallery / Library | **conflict** | shops on B1/L1, Reading Library on L4 | decide which the brief means as a shell |
| Music / DJ | correct | Live Music Venue, DJ Stage & Dance Floor | none |
| Ten levels, 281 suites | correct | 467 shells, 281 suites | none |

**Conflict that needs a decision first:** the missing spaces total far more floor area than the free
plates on L2. A Convention Centre at 2,800 m² plus four breakouts, two boardrooms and a 600-seat
theatre cannot fit the existing 212 × 144 m envelope without either a new wing, a second basement
level, or reducing suites. This is a plan decision (G1/G2 in the recovery plan), not a coding task.
Proposed options to choose from:

1. **West annex** on B1/L1/L2 for the Convention Centre; theatre above the L2 rear plate.
2. **B2 convention level** below the marketplace; theatre replaces part of the L2 rear plate.
3. **Reduce the residential count** on two floors to free a two-storey volume.

No option is implemented. The blueprint is required to choose.

---

## 8. Room templates

### What exists

| Asset | Where | Count | Assignable? |
| --- | --- | --- | --- |
| Starter suite | `server/starter.mjs` `STARTER_SUITE` | 1 (20 items) | Applied to every new account's suite at creation |
| Room presets | `src/game/catalog.ts` `ROOM_PRESETS` | 3 (Grand Suite 402, Midnight Penthouse, Maker Suite) | User-applied in the editor, as editable items |
| Creator themes | `shared/creator/library.mjs` `CREATOR_THEMES` | 6 | User-applied in the editor |
| Shell design defaults | `shared/meridian-room-design.mjs` | one per shell category | Compiled default, persisted only when published |

### Gap

There is **no template record**. Nothing can be assigned to a specific room, versioned, or restored
as "the original default". The three presets and six themes are client constants; the starter is
server code tied to account creation.

### Design

Add one shared template module, not a new store:

```js
// shared/room-templates.mjs
export const ROOM_TEMPLATES = [
  { id: 'suite_studio', name: 'Studio Suite', category: 'residential', version: 1,
    surfaces: { floor, wall }, mood, items: [ ...same item shape as STARTER_SUITE... ] },
  { id: 'suite_signature', ... },
  { id: 'venue_cafe', category: 'dining', ... },
];
export function templateFor(id) {}
export function applyTemplate(template, shell) {}   // returns a layout document
```

- Suites: add `template_id` and `template_revision` to the existing `suites` table (SQLite and the
  Neon mirror in `migrations/`). New accounts get `suite_studio`; assignment is a server write.
- Venue rooms: the template id lives in the shell design record (`designKey` already exists), so staff
  can restyle a venue without touching the plan.
- "Restore default layout" = re-apply the assigned template at its current version, then publish as a
  new revision. It is not a new write path: it calls the same `publishShellDesign()`.
- Changing a template never rewrites a saved room; the room keeps its revision until someone applies
  the template again. This is what keeps edits isolated.

---

## 9. Furniture customization and saved layouts

### 9.1 Verification of the nine required questions

| # | Question | Answer | Evidence |
| --- | --- | --- | --- |
| 1 | Which rooms have default furniture? | The player's residential suite, from `STARTER_SUITE` (20 items). Plan rooms are furnished by geometry builders, not by saved templates. | `server/starter.mjs`, `src/game/catalog.ts:82` |
| 2 | Do reusable room templates exist? | **Partially.** Three room presets, six creator themes, one starter suite. None is an assignable, versioned template record. | §8 |
| 3 | Can users rearrange furniture? | **Yes**, in build mode for their own suite and their own worlds. | `src/App.tsx` build handlers, `src/hud/BuildPanel.tsx` |
| 4 | Can users place, rotate and remove items? | **Yes** — place, rotate in 15°/90° steps, recolour, move, duplicate, delete, undo/redo. | `src/App.tsx:2243`, `handleApplyPreset:3240`, `src/game/furniture.ts` |
| 5 | Are layouts saved to the database? | **Yes for three owners:** suite (`suites.items_json`), player world (`worlds.items_json`), Meridian shell design (`meridian_room_designs.design_json.placements`). | `server/worlds.mjs:509`, `server/meridianDesigns.mjs:270-340` |
| 6 | Do saved layouts restore? | **Implemented, not browser-verified.** The suite loads `account.items/surfaces` on mount (`src/App.tsx:984`), the design API returns the stored revision, and the renderer reads `designFor(unit)`. | `src/game/resort/shellGeometry.ts:190` |
| 7 | Do multiple users see the same arrangement? | **Partially.** The owner's change is broadcast as `{ t: 'room' }` to members standing in the same suite, with a revision counter; shell designs are fetched, not pushed. | `server/realtime.mjs:590-649` |
| 8 | Do ownership and customization permissions work? | **Yes, server-side.** Suite edit requires standing in your own suite and owning it; designs allow staff any shell and a suite owner only their own; venue rooms are staff-only. | `server/realtime.mjs:590`, `canEditShellDesign()` |
| 9 | Are room changes isolated from other rooms? | **Yes by key:** one row per `shell_id`, one row per `owner_id`, one world per id. No shared document. | tables `suites`, `worlds`, `meridian_room_designs` |

### 9.2 Asset sizes and limits

- 476 catalogue items, 512 × 512 previews, all authored.
- Shell placements: `MAX_PLACEMENTS = 48` per shell (`shared/meridian-furniture-catalogue.mjs:73`).
- Suite/world items: `MAX_ITEMS_PER_ROOM = 320`, with per-storey caps (`shared/creator/library.mjs:872`,
  `server/validate.mjs:86`).
- Design revisions: append-only history per shell, rollback published as a new revision.

### 9.3 Placement rules today

| Rule | Client | Server |
| --- | --- | --- |
| Room boundary | yes (grid + walls) | yes (`placementInsideVolumeFor`, rotated footprint) |
| Furniture dimensions | yes (catalogue footprint) | yes (catalogue lookup, never client dimensions) |
| Collision with other furniture | yes (`gridMath` occupancy) | **no** |
| Doorway / circulation clearance | yes (doorway threshold in `gridMath.ts:312-337`) | **no** |
| Item validity, uid, rotation, scale | yes | yes |
| Wall items stay on their wall | yes (`shared/room-walls.mjs` openings) | partial (wall field accepted, not checked against openings) |

The server gap is the one to close before furniture is treated as authoritative: bounds alone let a
crafted request stack every item in one spot or block a doorway.

### 9.4 Target architecture (one layout per shell)

- **One document per shell.** `{ shellId, revision, templateId, items, surfaces, mood, updatedBy,
  updatedAt }`, stored in the existing `meridian_room_designs` payload (`placements`, `materials`,
  `lighting`, `features`). No new table.
- **Legacy suite record maps onto it.** The suite's `items_json` is the same item shape; a migration
  writes it into the suite shell's design once, then the suite route reads and writes the shell
  layout. Keep `suites.items_json` as a mirror for one release, then retire it. This removes the
  existing duplication rather than adding a third store.
- **Restore default** re-applies the assigned template and publishes a new revision.
- **Isolation** is by `shell_id`; a suite's layout cannot be read or written through another shell id.
- **Save** is one API call with `expectedRevision`; a mismatch returns `409 revision_conflict` and the
  client reloads. The same pattern already exists in `publishShellDesign()`.

---

## 10. Ownership and permissions

| Actor | Suite | Venue / public room | Lift | Template | Furniture layout |
| --- | --- | --- | --- | --- | --- |
| Owner (resident) | enter, decorate, lock, grant visits | visit | ride | choose from library | edit own suite layout |
| Granted visitor / doorbell | enter, no edit | visit | ride | — | read only |
| Resident (other floor) | gallery only | visit | ride | — | read only |
| Guest | own guest room floor, lobby, B1, L2, own suite | visit | ride | — | read only |
| Staff / admin | any | enter, restyle, lock | any, service lift | assign, retire | edit venue layout |
| Banned / blocked | no | no | no | — | — |

Enforcement points, all server-side: `shellCanEnter()`, `canPassDoor()`, `canEditShellDesign()`,
`canEditWorld()`, `resolveShellEntry()`. The client may hide a control; it is never the boundary.

---

## 11. Multiplayer furniture synchronization

Target sequence for one edit:

1. Occupant A (owner or granted editor) commits a placement. The client sends one operation with
   `expectedRevision` and the shell id.
2. The authority checks shell access, edit permission, placement rules (bounds, overlap, door
   clearance), then writes a new revision to the one layout row.
3. The authority broadcasts `{ t: 'shell_layout', shellId, revision, layout, by }` to every
   connection whose current shell is that shell.
4. Clients replace their layout only if `revision` is newer; a client with unsaved local edits shows a
   conflict prompt instead of dropping work.
5. A player who enters later receives the current layout in `shell_state` (or fetches it once), so the
   room looks the same to them.
6. Disconnect changes nothing: the layout is already committed. Session-only guest rooms keep their
   memory-only behaviour (M3), and their `t:'room'` path stays separate.

Rules: last committed revision wins; no client may write a revision; no broadcast crosses a shell
fence; no furniture message is trusted from a player outside the shell.

---

## 12. Camera, visibility and presentation

**Implemented, to be verified:** two camera modes; a universal interior occlusion registry that
registers real ceilings, walls and props (`RoomViewport.tsx:1479-1490`); a cutaway set
(`cutawayAroundSubject`, `shared/room-walls.mjs`); shell isolation of sibling rooms.

**Required behaviour to add or prove:**

- Iso: the entered room shows no ceiling, no overhead fixture, and no item attached to a hidden wall.
  A hidden wall must hide its door, frame, window, sign, shelf and sconce in the same frame.
- Third-person: ceiling present; camera clamped inside the entered shell; no view into the neighbouring
  suite through the cut seam.
- The avatar stays visible at every supported angle and zoom, including the Z-fold ~360 px viewport.
- No screenshot evidence exists for any of this. §13 makes it a test row, not a claim.

---

## 13. Test plan

### Automated (can run here)

| Command | Covers |
| --- | --- |
| `npm run check:elevators` | 34 lift module tests (state machine, capacity, queue, panels, shells) |
| `node --test server/test/meridian-shells.test.mjs` | registry integrity, access, capacity, presence, isolation, designs |
| `node --test server/test/meridian-multiplayer.test.mjs` | real WebSocket transitions, occupancy, capacity, disconnect cleanup |
| `npm run check:meridian-shells` | plan + registry + design gate, 483 shells |
| `npm run check:docs` | documentation truth gate |
| `npm run lint` / `npm test` / `npm run build` | typecheck, full suite, production build |

New automated tests required with the integration: door-aware entry and return (single and multi
door); shell isolation visibility; lift entry at/over capacity; slot release on exit and disconnect;
shared floor requests and door state; layout save/restore; layout survives disconnect; unauthorised
edit refused; one room's edit leaves its neighbour untouched; template restore.

### Manual matrix (cannot run here)

| Area | Desktop | Android | Mobile browser | ~360 px portrait | ~360 px landscape | Two clients |
| --- | --- | --- | --- | --- | --- | --- |
| Door enter/exit, same door | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Room isolation (no surrounding building) | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Residential hallway loop and centre lifts | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Lift call, wait, ride, exit, occupancy "3/8" | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Lift refusal at capacity, release on exit/disconnect | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Furniture place/rotate/remove/save/restore | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Same layout for two occupants | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Iso: no ceiling, no hanging fixture, hidden wall empties | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Third-person: ceiling present, no view through walls | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

Every ☐ needs a screenshot or recording attached to the delivery report. No row may be marked passed
because a unit test exists.

---

## 14. Status

| Item | Implemented | Partially implemented | Designed only | Blocked | Untested |
| --- | --- | --- | --- | --- | --- |
| 483 room shells | ✅ registry, authority, presence | door-driven entry, hallway shell, open L1/L2 shell | merge plan | — | browser |
| Door transitions | door state + suite/lobby mapping | door↔shell for 7 of 483 rooms | §3 | plan for hallway doors | two-client |
| Room visibility | shell fence + geometry isolation | isolation not driven by door, shared structure still attached | §4 | — | screenshots |
| Lifts | module, 34 tests | 10 shells not registered | §5 | registry patch | multiplayer |
| Templates | starter + 3 presets + 6 themes | no assignable template record | §8 | — | restore flow |
| Furniture edit | place/rotate/remove/recolour, undo | server collision and door clearance missing | §9 | — | persistence in browser |
| Suite layout save | DB + API + WS broadcast | legacy store separate from shell layouts | §9.4 | migration | two-client |
| Shell layout save | `meridian_room_designs` + revisions + `expectedRevision` | placements only for Meridian rooms | — | — | browser |
| Ownership/permissions | server-enforced | template rights undefined | §10 | — | live roles |
| Iso ceiling/wall rules | occlusion + cutaway exist | wall-attached item hiding unproven | §12 | — | all |
| L1 / L2 open rooms | geometry exists | 11 and 5 circulation shells, not one | plan change | decision D2 | — |
| Rectangle hallway floors | — | long spine + rear gallery | plan change | decision D1 | — |
| Missing venues | — | — | §7 options | blueprint | — |
| Economy Yuanzi/Tongbao | ✅ | — | — | — | live |
| Food → inventory → vitals | — | dining anchors restore vitals | §9 gap noted in audit | design | — |

---

## 15. Sequence and decision gates

**Decision gates (need Markk):**

- **D1** — residential plan: replace the spine galleries with a rectangle loop and centre the lifts.
  This rewrites plates, suite slots, maps, drawings and the shell gate.
- **D2** — L1/L2: merge the circulation shells into one open room shell per level. Changes capacities,
  exits, directory and map.
- **D3** — missing venues: annex, new basement level, or fewer suites (§7).
- **D4** — one furniture store: migrate `suites.items_json` into shell layouts, or keep the legacy
  suite editor for the legacy room only.
- **D5** — door-driven entry vs pose entry during migration: the brief requires door entry; keeping
  pose fallback risks two ways to enter one room.

**Order after the gates:**

1. Door-aware transitions for suites and the seven lobby doors; tests and screenshots.
2. All venue doors on B1, L1, L2, L9.
3. Lift shell registration, authority tick, client panels; multiplayer canary.
4. One shell per residential floor: **only after D1**.
5. Room templates and layout migration: **after D4**.
6. Missing venues: **after D3** and the blueprint.
7. Camera/ceiling verification pass on desktop and Android.

Each step ships behind the existing branch rules: no merge to `main`, no deploy, no live test.

---

## 16. What this plan does not prove

- No browser, device, screenshot or two-client test was run.
- The lift module is not integrated, and its 34 tests do not show a working lift in the building.
- The suite layout has never been saved and restored in a browser during this work.
- The blueprint and QA PDF were not reviewed. §7 stays open until they are supplied.
- The L1/L2 open-room and hallway-loop targets are **plan changes**, not edits to the current plan.


---

## 17. Approved Floor 1 room plan and vertical-circulation decision

Markk has approved the following design direction. This resolves the previous open-room question for L1 and supersedes the earlier D2 target of one single open L1 shell.

### L1 shell hierarchy

L1 has five primary room shells:
- l1.grand-atrium
- l1.fashion-hall
- l1.dining-hall
- l1.entertainment-hall
- l1.lifestyle-hall

The Grand Atrium is a room of its own, not merely a visual lobby area. Each hall is also its own room. The halls connect to the atrium through broad open architectural passages, so the physical floor reads as one continuous open public environment while multiplayer presence remains separated by shell.

Each hall contains multiple wall-fronted destinations. A destination such as a shop, restaurant, salon, arcade, event venue or service location may have its own child shell. These destinations are reached from the hall through a designed entrance along the wall. The entrance can be an open storefront, recessed glazed frontage, arch, broad double-door opening, illuminated portal, display-front opening or another venue-specific architectural feature. A plain single door is not the standard treatment.

Do not create enclosed corridors or full-height partitions to express shell boundaries. Keep the main hall floor open, preserve sightlines and use architectural language—flooring, lighting, signage, ceiling features and landmarks—to distinguish zones. Logical shell boundaries and physical walls are separate concepts.

### Transition behaviour

- Hall-to-atrium and atrium-to-hall movement uses the broad openings and changes the active shell.
- Hall-to-destination movement uses the destination's designed wall entrance and changes to that destination shell.
- Destination exit returns the player to the hall at the same entrance.
- All shells remain within the same Meridian city instance; no per-room server or city instance is introduced.
- Occupants share visibility and interaction within their current shell; separate shells remain isolated.

### Approved hall programmes

- Fashion Hall: clothing boutiques, shoes, accessories, beauty retail, salons and fitting destinations.
- Dining Hall: restaurants, cafés, food counters, food-court seating and individual dining venues.
- Entertainment Hall: arcade, game rooms, activities, event venues and social attractions.
- Lifestyle Hall: home and living stores, convenience retail, specialty shops and services.

These are expandable destination families, not a fixed tenant count.

### Building-wide vertical circulation

Remove every staircase and escalator from the final building design. Elevators are the only vertical transportation. Reclaim all former stair and escalator footprints for useful floor area, amenities, circulation or services. This decision applies to B1 through L9, not only L1.

### Supersession and implementation status

This decision resolves the L1 portion of D2. The prior target of one open L1 shell is replaced by five primary shells plus child destination shells. Existing notes describing stairs, escalators, one monolithic L1 shell, or the old circulation-shell count are historical baseline information until the canonical geometry and registry are updated.

This is a design-plan update only. The shared/resort-architecture.mjs geometry, generated A-01 drawing, shell registry, map/directory, transitions and tests have not yet been modified or verified against this decision. Those changes must be implemented together on a feature branch and validated before merge or deployment.
