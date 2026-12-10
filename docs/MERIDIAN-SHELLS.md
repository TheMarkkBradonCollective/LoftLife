# Meridian networked shells

Every independently enterable space in the LoftLife Meridian is one **shell**: a networked
location with its own id, capacity, access rule, occupancy, scripts, exits and room design. A
shell is not a server. All shells live in the existing `city:main` instance and share the existing
player registry; presence is fenced by the shell id, exactly as it was already fenced by floor and
suite number.

**One building. One master floor plan. Independent rooms. Independent networked locations.**

| Layer | Module | Owns |
| --- | --- | --- |
| Master floor plan | `shared/resort-architecture.mjs` | Envelope, level plates, room rectangles, cores, shared walls, vertical alignment |
| Suite numbering | `shared/hotel-layout.mjs` | 281 suite numbers, allocation, guest reserve |
| Shell registry | `shared/meridian-shells.mjs` | Unique ids, capacity, access, occupancy, transitions, scripts |
| Room design | `shared/meridian-room-design.mjs` | Per-shell finishes, lighting, furniture, features, revisions |
| Presence | `shared/presence.mjs` | Scene equality, now shell-fenced |
| Authority | `server/realtime.mjs`, `src/cloudflare/realtime.ts` | Shell transition, access, capacity, cleanup, occupancy |
| Client | `src/App.tsx`, `src/components/RoomViewport.tsx`, `src/net/` | Live shell resolution, pose stream, visibility, voice |
| Gate | `scripts/check-meridian-shells.mjs` | Plan + registry + design validation, `docs/meridian-shells.json` |

---

## 1. Audit findings

The audit read the plan, the suite layout, the door domain, the interaction domain, both realtime
authorities and the client scene pipeline. The shell layer was designed around what exists.

### What already worked and is preserved

- `shared/resort-architecture.mjs` is a real master plan: ten levels, composite plates, 41 L1 and
  50 B1 spaces, cores that align through every level they serve, and `validateArchitecture()`.
- `shared/hotel-layout.mjs` owns 281 suites, the preserved 301–311 … 801–811 ranges and the guest
  reserve. Nothing in this change renumbers a suite.
- Doors (`shared/doors.mjs`, `shared/door-interaction.mjs`) and the interaction pipeline
  (`shared/interactions.mjs`) are sound and server-authoritative. Suite doors already resolve to a
  room number and a gallery.
- Presence already carried `location`, `floor` and `zone`, and suites already used `room` as a
  fence. The shell field extends one rule rather than adding a second registry.
- There is one logical city instance (`city:main`) with a 64-player capacity, the same on Node and
  on the Durable Object. Instance resolution stays in `shared/instance.mjs`.

### Conflicts and gaps the audit found

| # | Finding | Evidence | Resolution in this change |
| --- | --- | --- | --- |
| S1 | The plan had rooms and suites, but **no location identity**. A shop, a corridor and a suite were all just `location: 'lobby'` (or `'marketplace'`) plus a floor. | `shared/presence.mjs`, `server/realtime.mjs` `ALLOWED_LOCATIONS` | Every enterable space now has a stable shell id derived from the plan. |
| S2 | Presence could only fence a whole floor or a suite number. Two shops on L1 merged; two roof decks merged. | `isSameScene` before this change | `isSameScene` returns shell equality whenever either record carries a shell. |
| S3 | There was no per-space capacity or occupancy anywhere. Only the whole city had a limit. | `server/realtime.mjs` `joinInstance`, `MAX_PLAYERS` | `resolveShellEntry` enforces a per-shell capacity from the registry; occupancy is derived from live members. |
| S4 | Access was binary by scene: a suite door had ownership, but a venue, service corridor or residents' gallery had no rule. | `shared/doors.mjs`, `shared/world-access.mjs` | Five access modes: public, residents, guest, staff, owner. Suite entry also accepts an accepted-doorbell grant. |
| S5 | Rooms had themes, but no **independently revisable design record**. `meridianFinish.ts` themes from the plan at build time, so a redesign meant editing shared code. | `src/game/resort/meridianFinish.ts` | `meridian-room-design.mjs` gives each shell a pure, revisioned design patch that cannot leave its rectangle or neighbour. |
| S6 | The plan has one "Private Cabanas" block, not individual cabanas. | `shared/resort-architecture.mjs` `roof-cabanas` | The block is tiled into four cabana shells **without changing the plan rectangle**. |
| S7 | L2 has no circulation space on the west/east lift banks, so a lift-bank-only vertical graph leaves some L2 concourses disconnected. | plan cores vs. `CASINO_SPACES` | The level arrival room is the vertical interchange; every level arrival links to every other arrival, matching the existing lift panel. |
| S8 | B1 reports floor 1 in App presence (`presenceFloor`), so a B1 and an L1 record look identical. | `src/App.tsx` `presenceFloor` (audit C4) | A shell carries its own level; B1 and L1 never share a shell id, so the coarse floor can no longer merge them. The map bug itself is unchanged and still open. |
| S9 | Two realtime authorities implement the same protocol separately. | `server/realtime.mjs`, `src/cloudflare/realtime.ts` | Both call the same shared registry and the same `resolveShellEntry`; neither owns a second set of rules. |
| S10 | The 3D builder constructs whole floors; there is no per-room scene loader. | `src/game/resort/resortBuilding.ts` | **Not resolved.** Shells have a lifecycle and loading state in data, but the Three.js builder still renders the whole floor. See §9. |

---

## 2. The shell registry

`shared/meridian-shells.mjs` derives every shell from `LEVELS` and `HOTEL_FLOORS`. It is generated,
never hand-listed, so a plan change cannot silently create an unnetworked room.

**487 shells**: 52 on the Lower Level, 41 on L1, 25 on L2, 55 on L3–L8, 34 on L9 and 5 on the
Roof (R). Each residential floor carries 47 suites (L7 has 46 because its central end slot is
housekeeping), so the tower has 305 suites: 281 rooms plus 24 Sky Penthouses on L9.

| Level | Shells | Categories present |
| --- | --- | --- |
| B1 Marketplace | 50 | retail, beauty, food hall, arcade, service, circulation, metro |
| L1 Grand Atrium & Four Wings | 41 | atrium, four wings, 24 destinations, lounges, restrooms |
| L2 Entertainment | 25 | gaming, arcade, nightclub, music, event, lounges, circulation, service |
| L3–L8 Residential | 55 each | residential loop, lift core, 47 suites (46 on L7), floor amenities |
| L9 Sky Residences | 34 | residential loop, lift core, 24 Sky Penthouses, club and sky lounges |
| R Roof | 5 | one shared roof shell (pool, bar and large lounge as one room) plus changing, restrooms, plant and service store |

### Identity

`meridian.<level>.<space>` — lower case, ASCII, at most 64 characters.

| Example | Meaning |
| --- | --- |
| `meridian.b1.fashion-footwear` | Footwear Hall, B1 |
| `meridian.b1.market-promenade` | Marketplace Promenade (B1 arrival) |
| `meridian.l1.arrival-hall` | Grand Arrival Hall (L1 arrival) |
| `meridian.l1.reception` | Reception & check-out |
| `meridian.l2.nightclub` | Meridian Nightclub |
| `meridian.l2.private-room-2` | Private Salon 2 |
| `meridian.l4.gallery-4-spine` | Level 4 central gallery (arrival) |
| `meridian.l4.suite-402` | Signature suite 402 |
| `meridian.r.roof` | The Roof: pool, bar, lounge, decks, cabanas and garden |
| `meridian.r.roof-restrooms` | Rooftop restrooms (enclosed) |

The complete registry, with every id, capacity, access mode, script, interaction and exit, is
written to [`meridian-shells.json`](./meridian-shells.json) by
`node scripts/check-meridian-shells.mjs`. `shellById()`, `shellsForLevel()`,
`suiteShellForRoom()` and `shellAt()` are the only lookup paths in code.

### Capacity

Capacity is per shell and configurable in two ways:

1. `SHELL_CAPACITY_BASE` sets a category limit; the room's own area then caps it at roughly one
   person per 1.8 m² (minimum 2, maximum 160).
2. `SHELL_CAPACITY_OVERRIDES` names a shell explicitly. There are 17 today, including the
   nightclub (120), the arrival hall (120), the event deck (100), the gaming hall (100) and the
   sky pool (80). The gate fails if an override names a shell that does not exist.

The server checks capacity on every transition. A player already inside a shell is never refused by
their own count, so a duplicate device or a reconnect cannot lock an owner out of their suite.

### Access

| Mode | Who | Examples |
| --- | --- | --- |
| `public` | anyone, including guests | arrival hall, shops, restaurants, pool, roof decks |
| `residents` | signed-in residents; a guest only on the floor of their own guest room | residential galleries and floor amenities |
| `guest` | guest sessions only | reserved for future guest-only spaces |
| `staff` | `admin`, `founder`, `moderator`, `staff` | back of house, service corridors, security, plant |
| `owner` | the suite owner, a visitor with an accepted doorbell grant, or staff | every suite shell |

An accepted doorbell now grants the visitor's account that suite shell
(`grantSuiteVisit` on both authorities). The grant is removed when the visitor's last connection
closes, so a stale visit cannot become permanent access.

---

## 3. Master floor plan and independent rooms

The plan modules remain the only source of position, size, plate and core data. The shell layer adds
no geometry.

The gate asserts, on every run:

- every enterable plan space has exactly one shell (the cabana block has four by design);
- every shell rectangle is on its level's real floor plates (sampled where a room crosses a plate
  seam); a suite is validated against its tested 14 × 14 m suite plan;
- every suite shell is on the level its number says;
- every shell can reach every level's arrival through doors, concourses, lifts, stairs or the
  escalator pair;
- exits are two-way;
- capacity overrides and design overrides name real shells.

### Independent design

`shared/meridian-room-design.mjs` gives each shell a design record:

```js
{
  version, shellId, category, revision,
  materials: { floor, wall, ceiling },
  lighting:  { mood, lux, colorTemp },
  furniture: [ids], features: [ids],
  signage, ambience, scriptOverrides,
  updatedBy, updatedAt
}
```

- Defaults come from the shell's category; `SHELL_DESIGN_OVERRIDES` restyles named rooms (the
  nightclub, the sky pool, the arrival hall and suite 402 today).
- `applyShellDesign(shellId, patch)` is pure: it returns a new revision and never mutates another
  shell. `designIsIsolated()` proves that no other shell changed.
- `validateShellDesign()` rejects an unknown finish, an unknown field, a lighting level outside
  20–2000 lux, a script the shell does not own, and any `roomRect` outside the shell's own plan
  rectangle. Growing a room past its rectangle is a **plan change**, not a design change.
- The renderer can read `shellDesign(id)` today; replacing a finish or furniture list is a local
  decision with no shared-code edit.

The designs are not yet written to the database (see §9). The record is already serialisable with a
revision, so wiring it to the existing account/world store needs no change to this API.

---

## 4. Transitions

A transition is a **network-location transition**, not a hidden mesh. The client sends the shell id
with its pose stream (or an explicit `{ t: 'shell' }` message); the gateway validates access and
capacity, commits the new shell, sends `shell_state` to the player and a `shell` event to the
instance. A refused transition leaves the player in their previous shell.

### Per-level arrivals and vertical routes

| Level | Arrival shell | Vertical links |
| --- | --- | --- |
| B1 | `meridian.b1.market-promenade` | stairs, all lift banks, two escalators to L1 |
| L1 | `meridian.l1.grand-atrium` | both L1 lift banks, four wing openings |
| L2 | `meridian.l2.casino-entry` | stairs, atrium lift banks, lift panel to every floor |
| L3–L8 | `meridian.lN.gallery-N-spine` | west/east/rear galleries, lift lobbies, stairs |
| R | `meridian.r.roof` | Bank A only (the atrium north lift); the rear lift and the stairs stop at L8 |

Every room exits to its nearest circulation shell and to its level arrival. Every suite exits to
the central gallery, or the rear garden gallery for rear-wing suites (336–347, 436–447).
Circulation shells connect to neighbouring concourses within 16 m and to the cores they touch.

### Doors

`shellForDoor()` maps the existing door ids:

- `suite-entry:402` → `meridian.l4.suite-402`, from `meridian.l4.gallery-4-spine`;
- `suite-entry:336` → `meridian.l3.suite-336`, from `meridian.l3.gallery-3-rear`;
- `lobby:food-court` → `meridian.l1.food-hall`;
- `lobby:boutique` → `meridian.l1.retail-hall`;
- `lobby:casino` → `meridian.l2.casino-entry`;
- `lobby:resort-wing` → `meridian.l1.spa-lobby`;
- `lobby:marketplace` → `meridian.b1.market-metro-hall`;
- `lobby:restrooms`, `lobby:offices` → their own shells.

Walking into a room resolves the shell from the live pose with door-threshold hysteresis
(`shellAt(level, x, z, { current, slack })`), so standing in a doorway does not make presence
flicker between the corridor and the room.

---

## 5. Multiplayer and presence

- **One instance.** Shells are scenes inside `city:main`; no room gets its own server.
- **One registry.** `instance.members` stays the only player list. Shell occupancy is a projection
  of it, never a second list.
- **Isolation.** `isSameScene(a, b)` returns shell equality when either record has a shell.
  Visibility, local chat, voice signalling, the voice audio graph and seat occupancy all already
  use this function, so all of them inherit the fence.
- **Accurate counts.** `shellOccupants()` de-duplicates by account, so two devices are one
  occupant. `shellOccupancy()` returns only occupied shells and feeds the ready payload and
  `/api/presence`.
- **No ghosts.** A player leaves the shell when the instance membership is removed (leave,
  disconnect, replacement). There is no separate occupancy store to go stale.
- **Full rooms.** `resolveShellEntry()` refuses entry at capacity with `shell_full`; the client
  receives the ordinary error channel, stays in the previous shell and reads a human message.
- **Reconnect.** The client re-resolves its shell from its live pose every 100 ms, so a re-entry
  restores the correct room state without a stored session.
- **Android and PC.** Presence records carry no platform field. Both devices send the same shell
  and floor and resolve the same scene.

`/api/presence` now includes `meridian` (registry summary) and `shells` (occupied shell counts).

---

## 6. Scripts and interactions

Every shell declares the scripts it may run and the interactions it exposes. The script ids are
assignments, not new engines: they say which existing system a room belongs to, so a shop, a
restaurant, a lounge, a gaming salon, an arcade, an event space, a suite, a lift lobby and a service
room each run their own logic without touching another shell.

| Category | Scripts | Interactions |
| --- | --- | --- |
| `retail` | `shop.catalog`, `shop.purchase`, `shop.fitting` | browse, purchase, try-on |
| `dining` | `dining.menu`, `dining.seat`, `dining.serve` | view-menu, sit, order |
| `nightlife` | `nightlife.entry`, `nightlife.dance`, `nightlife.dj` | dance, request-track, sit |
| `gaming` | `gaming.table`, `gaming.players-club`, `gaming.high-limit` | join-table, sit, view-rules |
| `arcade` | `arcade.cabinet`, `arcade.match`, `arcade.scoreboard` | play, watch, join-match |
| `event` | `event.schedule`, `event.join`, `event.host` | view-schedule, join, host |
| `wellness` | `spa.treatment`, `spa.relax`, `fitness.session` | book, relax, exercise |
| `pool` | `pool.swim`, `pool.cabana`, `pool.bar` | swim, reserve-cabana, order |
| `outdoor` | `outdoor.rest`, `outdoor.view` | sit, enjoy-view |
| `lounge` | `lounge.seat`, `lounge.social` | sit, chat |
| `circulation` | `circulation.navigate` | walk, use-lift, use-stair |
| `service` | `service.request` | request |
| `residential` | `suite.ownership`, `suite.furniture`, `suite.doorbell` | enter, customize, lock |

Named overrides: reception runs `frontdesk.check-in`, `frontdesk.keys`,
`frontdesk.reservations`; concierge runs `concierge.journeys`, `concierge.bookings`; guest services
runs `frontdesk.services`; the lobby bar adds `bar.serve`.

All gaming is virtual social entertainment. There is no real-money wagering anywhere in the shell
definitions.

---

## 7. Performance and lifecycle

- Shell records are static data, created once at module load; a transition costs one map lookup,
  one permission check and one capacity scan of the instance members.
- Rejections are throttled to one message per shell per 1.5 s, so a position-derived stream cannot
  flood the error channel.
- Room designs are pure data; the renderer reads the one it needs and shares material ids.
- No geometry is duplicated by the shell layer.
- The renderer loads room geometry as independent units. For an active non-circulation
  shell, the client now isolates that shell's room group, retains its invisible ground-picking
  plane, and hides sibling rooms plus shared concourse geometry. Circulation shells keep the
  shared concourse view. The room's own floor, finishes and directional wall cutaway remain
  available while isolated.

---

## 8. Tests and checks

| Check | Result |
| --- | --- |
| `node --test server/test/meridian-shells.test.mjs` | 18 tests, all pass |
| `npm test` (full suite, including the L2 and shell tests) | 627 pass, 0 fail |
| `npx tsc --noEmit` | exit 0 |
| `node scripts/check-meridian-shells.mjs` | exit 0, 487 shells, 0 problems |
| `npm run check:docs` | exit 0 |
| `npm run check:meridian` | exit 0 |
| `validateArchitecture()` | empty problem list |
| `validateShellRegistry()` | empty problem list |
| `validateShellDesigns()` | empty problem list |
| `npm run build` | exit 0 (16.6 s, chunk-size warning only) |

The shell tests cover: registry integrity; one shell per enterable space; unique ids; capacity
configuration and enforcement; full-room refusal without refusing an existing occupant; public,
residents, guest, staff and owner access; presence separation between two shops and between B1 and
L1; identical presence rules for two devices; accurate de-duplicated occupancy; disconnect
cleanup; pose resolution with door hysteresis; every shell reaching the rooftop; door-to-suite and
door-to-gallery mapping; independent redesign with neighbour isolation; rejection of out-of-bounds
and unknown design patches; master-plan agreement; and a privacy-safe directory.

Not tested here: a live browser walkthrough, a real two-client session, and a physical Android
device. Those remain unchecked.

---

## 9. Completed, incomplete and blocked

### Completed

- 487 shells, each with a unique id, category, capacity, access mode, scripts, interactions, exits
  and design.
- Master-plan gate that fails if a shell leaves its floor, loses an exit or cannot reach the
  building's arrivals.
- Per-shell capacity enforcement and live occupancy on both realtime authorities.
- Shell-fenced presence, local chat, voice and seat occupancy; de-duplicated counts; cleanup on
  leave and disconnect.
- Doorbell grant as suite access, removed on disconnect.
- Pure, revisioned, isolated room-design layer with bounds and catalogue validation.
- Client pose stream carries the shell; suite, gallery and room resolution; visibility and voice
  respect the fence.
- Registry artefact (`docs/meridian-shells.json`), gate script, tests and this document.

### Incomplete

- **Cross-device visual verification.** Room-shell isolation is implemented in the renderer,
  but still needs physical Android/tablet and desktop walkthroughs. Automated viewport checks
  alone do not establish touch-device behavior or final camera feel.
- **Design persistence and studio.** Design overrides are shared configuration; there is no
  database table, API or studio UI yet. The record already carries a revision and `updatedBy`.
- **Flagship gameplay.** Shop purchase flows, arcade games, gaming tables and the nightclub still
  use the existing interactions and hint strings. The scripts are assigned per shell but the games
  themselves are not new.
- **Explicit `enterShell()` on door click.** Doors already change scene and the next pose resolves
  the shell; the explicit API exists but the door UI does not call it.
- **B1 presence floor.** The shell fence isolates B1 correctly, but `presenceFloor` still reports 1
  for the marketplace, so the map/minimap floor is still wrong there (audit C4).
- **Suite interiors in the plan.** Suites use their plan door marker and the tested 14 × 14 m suite
  plan; the master plan still has no suite volume rectangle (audit M2).

### Blocked

- **Two-device verification.** No Android device and no second browser session were available.
- **Browser walkthrough and screenshots.** Not run in this workspace.
- **Database migration for design state.** The environment has no `DATABASE_URL`; a Neon migration
  and Worker parity are required before design changes can persist in production.

---

## 10. Changed files

| File | Change |
| --- | --- |
| `shared/meridian-shells.mjs` | **New.** Registry, capacity, access, transitions, occupancy, plan gate |
| `shared/meridian-room-design.mjs` | **New.** Independent design records, patches and validation |
| `shared/presence.mjs` | Shell fence in `isSameScene`, `sceneShell()` |
| `server/realtime.mjs` | Shell transition, occupancy, doorbell grants, shell-ready payload, presence counts |
| `src/cloudflare/realtime.ts` | The same rules on the Durable Object |
| `src/net/realtime.ts` | `shell` on presence, `enterShell()`, shell in the pose |
| `src/net/voice.ts` | Shell in the voice scene context |
| `src/session.tsx` | Shell on `setPose` and `setVoiceAnchor` |
| `src/App.tsx` | Live shell resolution from the pose, shell in presence and voice |
| `src/components/RoomViewport.tsx` | Shell in the local scene test |
| `server/test/meridian-shells.test.mjs` | **New.** 17 acceptance tests |
| `scripts/check-meridian-shells.mjs` | **New.** Plan/registry/design gate and registry export |
| `docs/meridian-shells.json` | **New.** Generated registry for all 487 shells |
| `package.json` | `check:meridian-shells` |
| `docs/MERIDIAN-SHELLS.md` | This document |
| `docs/MERIDIAN-BUILDING.md`, `README.md` | Links and the shell summary |

No commit, merge or push was made. Nothing was deployed.
