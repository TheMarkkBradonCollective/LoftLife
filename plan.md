# LoftLife — Product Vision & Development Plan

_Last updated: 9 December 2026_

> **Update — 9 December 2026 (owner-approved, docs-only, supersedes the earlier 9 December 2026 note on footprint, levels, elevators and Roof):** one unified building plan — **LL → 1 → 2 → 3–9 → R** (§11). Lower Level (formerly B1 / basement, Marketplace), L3–L9 and Roof are huge and square, 124.0 m × 124.0 m covering the whole plus bounding box; only L1 and L2 are plus / cross-shaped, and the square's four corners overhang empty space outside L1/L2, leaving four corners of covered empty space below (shade from the sun). L9 is not the rooftop — Roof is a separate level after L9. Elevators: 4 per bank, 8 total; only the back-side bank (Bank A, main L1 bank) goes all the way up and down (Lower Level through Roof), the front-side bank (Bank B) serves L2–L9 only; each elevator is its own moving room, max 10 people per elevator. Roof is reached only by Bank A, with a bar back-to-back with that main elevator by the pool and pool + bar + large lounge as one big room. L1 has five primary rooms — Grand Atrium centre plus Fashion Wing, Dining Wing, Entertainment Wing and Lifestyle Wing, all four wings equal size; L2 has 2 wings only, left Casino (free-chip virtual entertainment only) and right Cannabis Lounge, north arm Theatre, south arm Nightclub at the front; L2 is taller than L1; there are no stairs anywhere, elevators only; per-room default capacities are recorded in §11.0 (the Grand Atrium alone holds 131; there is no single 131 total for L1/L2); currency is Yuanzi and Tongbao. Dimensions follow the LoftLife Meridian Blueprint (master plan); where a detail sheet and the master blueprint disagree, the master blueprint governs. No code, geometry, shell registry, tests or deployment were changed by this update, and no blueprint PDFs were uploaded to the repo. Implementation is held off until all floor plans are finished; Freebuff is to follow this merged plan. The built stack is the **eleven-level** Meridian: Lower Level, L1, L2, L3–L9 and the Roof (R). L9 is the Sky Residences floor; the Roof is a separate level after L9 and is reached by Bank A only.
>
> **Update — 10 December 2026 (owner-approved makeover decisions, supersedes the 9 December wording on L9, the Roof and the registry totals):** L9 is built (Sky Residences, suites 901–924) and the plan is eleven levels. The Roof is one shared public room (pool, bar and large lounge, capacity 140) plus four enclosed service rooms (changing rooms, restrooms, plant, store). With the eight lift cars counted as shared rooms (10 passengers each), the registry is **495 shells, total capacity 9,695**. The exterior is rebuilt to the plan's **124.0 × 124.0 m** square massing on the approved 212 × 144 m parcel; L1 and L2 stay plus-shaped. Door-tap entry with same-door return is the required transition.

> **LoftLife is a living 3D social gaming world.** It combines immersive world exploration, responsive gameplay and multiplayer interaction with expressive avatars, personal spaces and player-created destinations. Players should have a great time without being required to roleplay.

This document is the product-level source of truth for what LoftLife is meant to become and why. It complements, rather than replaces, the implementation-focused [docs/ROADMAP.md](docs/ROADMAP.md), architecture notes and validation reports.

> **Delivery status:** the authoritative per-requirement state is
> [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md); the recovery sequence is
> [docs/RECOVERY-PLAN.md](docs/RECOVERY-PLAN.md).

- [Discord community integration](docs/DISCORD-COMMUNITY-INTEGRATION.md) — official server structure, private user-created city categories, account linking, role synchronization, permissions, bot architecture and rollout phases.

---

## 1. The vision

LoftLife takes inspiration from two different strengths:

- **FiveM-inspired world immersion:** a believable, connected city; enterable places; movement and transportation; a sense of scale; multiplayer presence; and environments that feel like places rather than menus.
- **HighRise-inspired social creativity:** expressive customizable avatars, personal spaces, furniture, clothing, social gathering places and player creativity.
- **LoftLife's own identity:** gameplay and interaction are foundational. The world is something players explore, use, build in and experience together — not simply a backdrop for chat.

**The target feeling:** a 3D social game where players can explore a city, visit destinations, meet friends, build homes and venues, interact with objects, attend events and play activities at their own pace.

### What LoftLife is not

- It is not a roleplay server where players must adopt a job, character or storyline.
- It is not only a chat room with avatars.
- It is not only a room decorator or a collection of disconnected scenes.
- It should not imitate FiveM, HighRise or another game's protected identity, content or assets.

Roleplay-style systems may be explored as optional experiences later, but they must never be a requirement for the core game.

## 2. Core design rules

These rules should guide feature requests, code reviews, world design, UI decisions and future development prompts.

1. **If players can see it, ask whether they should be able to interact with it.** Decorative objects are allowed, but prominent objects should have a clear purpose or an intentional reason they are non-interactive.
2. **If players can visit it, give them something worth doing there.** Every destination should offer something to explore, interact with, or do with other players.
3. **One consistent interaction language.** Doors, furniture, counters, transport, activities and devices should use predictable proximity prompts, input behavior, feedback and multiplayer synchronization.
4. **World first, not disconnected blocks.** Streets, buildings, sidewalks, districts, transit and landmarks must fit together as a coherent place.
5. **Gameplay before empty visual scale.** A smaller area with useful interactions is better than a huge empty map.
6. **Multiplayer truth over visual illusion.** Presence counts, movement, object state, seating, activity state and voice status must reflect authoritative live state. Never show a player as moving or online when the server says otherwise.
7. **Creative freedom with clear permissions.** Owners control access; visitors can explore without receiving edit rights; collaborators receive only the rights granted to them.
8. **No forced roleplay.** Socializing, exploring, creating and playing activities must all be valid ways to enjoy LoftLife.
9. **Consistent across devices.** Mobile, tablet, desktop browser and future installed clients should share the same game rules and world state, with controls composed for each device.
10. **Preserve working systems.** Extend the existing game and its established decisions; do not casually replace or simplify the hotel, city, multiplayer, avatar, building or HUD foundations.

## 3. The six product pillars

### Pillar A — A world worth exploring

TheCity should feel like a real, connected world rather than a uniform grid of repeated blocks.

- Build recognizable districts and neighborhoods with a clear purpose and visual identity.
- Use streets sized for the places they serve; blocks and parcels should vary to fit buildings, parks and public spaces.
- Give major corridors appropriate scale. **M Street is the primary city avenue** and should read as a major eight-lane road (four lanes in each direction), with important destinations concentrated along it.
- Keep road hierarchy, intersections, sidewalks, crossings, transit stops, landscaping and building entrances coherent.
- Place buildings intentionally. No overlapping structures, blocked entrances, floating assets, impossible road connections or buildings that do not fit their lots.
- Use believable transitions between exterior spaces and interiors.
- The airport should be a major, unmistakable destination. The clothing shop should be its own city location, not an airport department.
- Include public places that encourage spontaneous social play: parks, plazas, community spaces, shopping, entertainment and event venues.

The map should be laid out as a designed world, not just a grid filled with generic building boxes. Existing A–Z and 1st–30th street naming is a foundation, not a reason every block must be identical.

### Pillar B — Gameplay and meaningful interaction

Create a shared interaction framework rather than implementing one-off buttons for every object.

Interaction categories should include:

- **Enter/use:** doors, gates, elevators, terminals, counters, kiosks, appliances and devices.
- **Furniture/social:** sit, stand, lie down where appropriate, use tables, gather around shared objects and trigger paired/group-friendly animations.
- **Carry/use objects:** pick up, place, equip, activate or put away supported objects, with sensible ownership and persistence rules.
- **Entertainment:** arcade cabinets, bowling, pool, basketball, music and DJ equipment, dance areas, stages, screens and event equipment.
- **Transport:** board, ride, choose a destination, sit in assigned seats, disembark and receive clear travel feedback.
- **Social expression:** wave, dance, cheer, point, greet and other emotes; synchronize shared animations where needed.
- **Location-specific activities:** every major venue should have a reason to visit beyond looking at its décor.

Each interaction should define: activation range, prompt and input, eligibility/permissions, state transition, visual/audio feedback, persistence needs, multiplayer authority, cancellation/exit behavior and accessibility.

The whole-building requirements for doors, room entry and exit, furniture editing and saved layouts are in §11.

### Pillar C — Social multiplayer that feels alive

- Accurate live player presence and counts, with clear distinction between local/offline, guest and authenticated states.
- Smooth synchronized player movement and animation, with stationary players staying stationary.
- Friends, direct messages, city/world/party chat, parties and join-friend travel.
- Proximity voice with whisper/talk/shout ranges and accessible microphone controls.
- Shared object and activity state where players are expected to see the same result.
- Reliable reconnect, session expiry, instance capacity and guest behavior.
- World instances that remain available to authorized visitors even when the owner is offline; availability is separate from privacy/access. Worlds are unavailable only while in Edit Mode or maintenance.
- Browser permission prompts and device limitations must be handled honestly. Do not substitute fake counts or local-only movement for real multiplayer state.

### Pillar D — Creation, building and ownership

LoftLife should support many kinds of player-created places, not just decorated bedrooms.

- Homes, apartments, rooms, venues, nightclubs, bars, restaurants, shops, offices, parks and event spaces.
- Full construction vocabulary: floors, wall segments, wall finishes, ceilings, stairs, ramps, doors, windows, railings and structural pieces.
- Furniture, lighting, appliances, décor, storage, signs, counters and interactive props.
- Venue equipment: DJ decks, speakers, mixers, stage pieces, lighting rigs, screens, dance floors, bars and seating.
- Placement tools with move, rotate, duplicate, delete, snapping, collision/overlap checks, undo and redo.
- Room and building layouts that support different footprints and multi-floor structures.
- Public, private, invite-only, friends-only and collaborative access modes, with clear owner/editor/visitor permissions.
- Collaborative building should be live and understandable; visitors must not accidentally edit.
- Custom uploaded assets are a later capability and require validation, licensing, moderation, performance budgets and storage-cost controls before release.

**Asset authenticity rule:** when the project calls for images or previews of actual catalog items, use the real corresponding item assets. Do not use fabricated images that pretend to be existing inventory. If a real asset is unavailable, label the item as a placeholder rather than misrepresenting it.

### Pillar E — Avatar identity and personal spaces

- Customizable 3D characters with consistent proportions, animation and readable identity.
- Foundational facial features are a paid character makeover service; hair and makeup can be changed at the home bathroom mirror and professional salons.
- Clothing shops are browse-and-purchase. Purchased clothing enters inventory; outfit changes happen at the home closet. Players can save unlimited outfits.
- Personal hotel suite and player-owned worlds should feel like destinations, not admin screens.
- Preserve the established hotel journey: enter through the lobby, use the elevator, reach the correct floor and visit a suite. Keep hotel navigation and room ownership coherent as the hotel expands.
- The hotel foundation is now the LoftLife Meridian — one unified eleven-level stack, **LL → 1 → 2 → 3–9 → R**: Lower Level (LL) marketplace, L1 lobby, L2 gaming and entertainment, L3–L9 residences, and Roof on top as a separate level after L9. Lower Level, L3–L9 and Roof are huge and square, 124.0 m east–west × 124.0 m north–south, covering the whole plus bounding box; only L1 and L2 are plus / cross-shaped (see §11). L1 has five primary rooms: Grand Atrium at the centre plus Fashion Wing, Dining Wing, Entertainment Wing and Lifestyle Wing. Capacity and allocation are resolved in `shared/hotel-layout.mjs` (281 suites, 47 door slots per floor, 24 guest rooms); the earlier hotel target is superseded.

Every independently enterable space is a networked room, and a room is entered and left through the door that was used. The circulation, template and layout requirements are in §11.

### Pillar F — Activities, events and reasons to return

Build repeatable, approachable activities that work with friends or strangers without requiring roleplay.

Potential activity catalogue:
- Arcade games and skill challenges.
- Bowling, pool and other venue games.
- Basketball and casual sports.
- Dance floors, dance-offs and emote challenges.
- DJ sessions, concerts, performances and community events.
- Shopping, exploring, collecting and discovery.
- Venue-hosted activities and player-created events.
- Cooperative activities and party challenges.

Activities should be introduced in small, testable slices. Each needs clear rules, start/join/leave behavior, multiplayer synchronization, reward policy (if any), accessibility and abuse prevention. Do not add rewards or economy rules without an explicit design and playtesting.

## 4. The first-session experience

A new player should be able to understand LoftLife without reading a manual.

1. Enter as a guest or create/sign into an account.
2. Arrive in a clear, welcoming starting location.
3. Learn movement, camera and the primary interact action naturally.
4. Discover a few meaningful nearby objects and destinations.
5. See other players with accurate presence and synchronized movement.
6. Find social tools without losing control of the character.
7. Visit a memorable location or activity.
8. Understand how to return to a personal space and how building works.

Guest access is a low-friction way to experience the shared city. Account-only features and guest restrictions must remain clear; never imply that a temporary guest has persistent ownership or account capabilities.

## 5. Existing foundation — preserve and build on it

The current README and implementation documentation describe these foundations. They are not a claim that every production path has passed live acceptance testing.

- **Client:** React, TypeScript, Three.js and Vite; responsive gameplay HUD for mobile portrait/landscape, tablet portrait/landscape, desktop browser and installed desktop presentation.
- **Server and realtime:** Node/Express + SQLite for local development; Cloudflare Worker, Neon Postgres and Durable Objects for production online services.
- **Accounts and identity:** account sessions, guest sessions, persistent character/profile and server-side validation.
- **Social:** friends, requests, blocking, city/world/party chat, DMs, presence, parties and proximity voice signalling.
- **Worlds:** player-owned spaces, publishing, access modes, collaborator permissions and building foundations.
- **Economy:** two currencies, Yuanzi and Tongbao — wallet, TG-Banking account and card, physical cash, server-priced shop, inventory, append-only ledger and daily reward. Legacy ledger tags are read-only. No MARKS currency. Earning rates, pricing and real-money monetization remain explicit product decisions; no rates are invented here.
- **TheCity:** A–Z diagonal streets × 1st–30th streets, city map, procedural buildings, traffic and street signals.
- **Hotel:** the eleven-level Meridian, its 305 suites and its circulation are implemented; footprint coherence, circulation wiring and verification are tracked in the [recovery plan](docs/RECOVERY-PLAN.md). The approved building shape is the unified stack in §11 (Lower Level, L3–L9 and Roof square 124.0 m × 124.0 m; only L1 and L2 plus / cross-shaped); the implementation status in §10/§11.8 is unchanged by this plan update.
- **Transportation:** airport and travel flows plus two rideable LoftLine routes are documented in the current implementation.
- **Testing:** automated API, permission, economy, voice, transit, city presence/capacity and Worker-path checks exist. Automated tests do not replace live two-device acceptance testing.

For exact current status, see [README.md](README.md), [docs/ROADMAP.md](docs/ROADMAP.md), [docs/MULTIPLAYER-VALIDATION.md](docs/MULTIPLAYER-VALIDATION.md) and [docs/AUDIT.md](docs/AUDIT.md).

## 6. Development priorities

Priorities are ordered to protect the core experience and avoid adding large amounts of content on an unreliable foundation.

### P0 — Make the current shared world trustworthy

- Complete live production validation with two or more independent devices/accounts and guest sessions.
- Verify that player counts match actual connected players and update correctly on join, leave, reconnect and expiry.
- Verify movement is synchronized in both directions and stationary avatars do not drift.
- Validate chat, party invitations, join-friend travel, proximity voice and guest restrictions in the deployed environment.
- Verify Neon migrations, Cloudflare Worker and Durable Object behavior against the production configuration.
- Add repeatable monitoring for connection count, instance occupancy, reconnects, errors and server health without exposing private player data.

### P1 — Establish the world and interaction foundation

- Audit the city as a connected environment: road hierarchy, M Street, district layout, varied block sizes, landmark placement, airport scale, standalone clothing shop and clean building/road alignment. **Overhaul v2** (Kenney shells + layout variance) is tracked in [docs/CITY-OVERHAUL.md](docs/CITY-OVERHAUL.md) and [docs/CITY-MASTERPLAN.md](docs/CITY-MASTERPLAN.md) §9 — grid lock on aesthetics is lifted; addressing and validation gates are not.
- Establish one reusable interaction registry/schema and prompt/feedback system for world objects.
- Define synchronized interaction state and server authority for shared objects.
- Add collision-aware movement and server-side validation so players cannot pass through blocked geometry.
- Verify hotel navigation, room addressing, guest visits and the intended expanded hotel layout.
- Create an interaction coverage matrix for every existing major location.

### P2 — Make destinations playable

- Build a small end-to-end activity slice (for example, one arcade game or pool table) using the shared interaction framework.
- Add venue-ready building pieces and functional equipment, beginning with a complete club/venue kit.
- Make public destinations feel distinct and worthwhile.
- Add activity and event lifecycle support: discover, join, participate, leave and cleanly recover after disconnect.
- Keep all activity rewards disabled until economy rules are explicitly designed.

### P3 — Expand creation and social experiences

- Expand multi-floor construction and structural pieces.
- Improve collaborative editing, revision history, conflict handling and visitor clarity.
- Expand the catalog with real, consistently presented item imagery.
- Add more shared activities and player-hosted events.
- Add world discovery tools and clearer destination information.

### P4 — Platform expansion and scale

- Prototype the existing REST/realtime protocol in a Unity 6 client.
- Deliver Windows desktop and Android APK targets when input, rendering, account, asset and realtime parity are proven.
- Add TURN relay for voice after choosing an operating-cost approach.
- Load test beyond the current 64-player shared-city capacity; make queue/instance decisions from measurements.
- Add custom asset upload only after moderation, licensing, validation and storage policy are ready.

## 7. Definition of done

A feature is not done merely because a button or model appears.

A gameplay feature is done when:
- It works with keyboard/mouse and the relevant touch layouts.
- Its prompt, control, feedback and exit path are understandable.
- It handles unavailable permissions, disconnects and invalid states.
- Shared state is authoritative and consistent for all players who should see it.
- It has automated coverage for important rules and manual acceptance where real devices or production services are required.
- It does not break existing hotel, city, avatar, building, social or travel behavior.

A destination is ready when:
- Its geometry, roads, entrances and neighboring spaces fit together.
- Players can enter and navigate it.
- It has at least one meaningful activity or interaction, or a deliberate social/exploration purpose.
- It performs acceptably on supported mobile and desktop targets.
- Its multiplayer and permissions behavior is verified.

A release is ready when:
- Build, typecheck and automated tests pass.
- Cloudflare/Neon deployment and migrations are verified.
- Real-device and multi-client smoke tests pass for the changed systems.
- Known limitations are documented rather than hidden.

## 8. Product decisions that must not be guessed

- Yuanzi and Tongbao earning rates, item pricing and any real-money purchase rules.
- Paid item catalogue and exact pricing beyond the existing server-defined prices.
- Custom upload licensing, moderation and technical limits.
- Activity stakes and reward values. The casino's chip policy is decided (9 December 2026, owner-approved): the Casino is free-chip virtual entertainment only — no real-money gambling, no cash in or out, no buying chips with real money (gate G2 resolved on this point; other activity stakes/rewards remain undecided).
- Activity reward values and any competitive ranking rules.
- Any feature that creates recurring hosting, voice relay, storage or moderation costs.

## 9. Documentation map

- [README.md](README.md) — project overview, quick start, current feature summary and commands.
- [docs/ROADMAP.md](docs/ROADMAP.md) — implementation status and near-term engineering sequence.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — topology, data model, trust boundaries and production architecture.
- [docs/MULTIPLAYER-VALIDATION.md](docs/MULTIPLAYER-VALIDATION.md) — automated and manual multiplayer validation.
- [docs/HUD-REDESIGN.md](docs/HUD-REDESIGN.md) — gameplay HUD and device presentations.
- [docs/DEVICE-COMPATIBILITY.md](docs/DEVICE-COMPATIBILITY.md) — device/input matrix and compatibility notes.
- [docs/AUDIT.md](docs/AUDIT.md) — repository audit and known limitations.
- [docs/WORLD-COHESION-SLICE-1.md](docs/WORLD-COHESION-SLICE-1.md) — first interior camera & lighting increment toward P1 world foundation.

---

**North star:** if players can see it, consider how they can interact with it. If they can visit it, give them something worth doing there. Build a world people want to explore together — without making roleplay mandatory.

## 10. Delivery status — catalog, characters, city and multi-floor build

Status is literal: **Done** means implemented here and covered by an automated check; **Blocked**
names missing external access; **Next** is unstarted. Deeper detail lives in
[docs/CATALOG-EXPANSION.md](docs/CATALOG-EXPANSION.md),
[docs/CHARACTERS-NPCS-VEHICLES.md](docs/CHARACTERS-NPCS-VEHICLES.md) and
[docs/BUILDING-MULTIFLOOR.md](docs/BUILDING-MULTIFLOOR.md).

| Area | Status | Evidence |
| --- | --- | --- |
| Authored catalog (476 items, 95 model kinds) | Done | `shared/catalog/expansion.mjs`, `server/test/catalog-expansion.test.mjs` |
| Third-party Kenney library removed (only self-made catalog items remain) | Done | catalog 476 items, all authored in `src/game/models` |
| City crowd (50 agents, sidewalk loops, corner crossings, venue visits, reactions, LOD/recycling) | Partial | `shared/city-crowd.mjs`, `src/game/cityCrowd.ts`; implemented and checked, **not wired into the rendered city** |
| Animation foundation (13 states, distance-driven stride, server validation) | Done | `shared/animation.mjs`, `src/game/avatar.ts`, `server/realtime.mjs` |
| LoftLine transit (4 buses, 2 metro trains, server-owned seats) | Done | `server/transit.mjs`, `RoomViewport.tsx` |
| Ambient city traffic (16 cars, 6 parked cars) | Partial | `src/game/cityTraffic.ts`; implemented and checked, **not wired into the rendered city** |
| Vehicle enter/exit animation and seating metadata | Done | `shared/animation.mjs`, `src/game/avatar.ts`; free driving is not implemented |
| Placement persistence (online-mount autosave gate, integer cell snapping) | Done | `src/App.tsx`, `src/game/gridMath.ts`; verified by live place → PUT 200 → reload |
| 476 transparent previews rendered from the actual models | Done | `npm run assets:check` |
| Preview ↔ model provenance (signature + image hash) | Done | `shared/catalog/preview-manifest.json` + manifest tests |
| Catalog search, filters, collections, live 3D inspector | Done | `src/hud/BuildPanel.tsx`, `src/components/ShopModal.tsx`, `ModelInspector.tsx` |
| One price table for client, Node API and Cloudflare edge | Done | `server/economy.mjs`, `src/cloudflare/{economy,worker,worlds}.ts` |
| Multi-storey construction (4 levels, per-floor styles, rooftop) | Done | `shared/building.mjs`, `src/game/floorShells.ts`, `docs/BUILDING-MULTIFLOOR.md` |
| Stairs as storey transitions + storey-local collision | Done | `src/components/RoomViewport.tsx`, transition tests |
| Multi-storey persistence incl. Worker parity | Done | `server/validate.mjs`, `server/test/multifloor.test.mjs`, API round-trip test |
| Wall-run joining for structural pieces | Partial | bounding-box alignment only; no mitred curves |
| Catalog schema + generated seed | Done, not applied | `migrations/0009_catalog_expansion.sql`, `scripts/export-catalog-sql.mjs` |
| R2 upload (previews + GLBs + textures + manifests) | Blocked | `npm run assets:upload` needs `CATALOG_R2_BUCKET` + `CLOUDFLARE_API_TOKEN`; script is dry-run verified |
| Production build excludes R2-hosted assets | Done | `vite.config.ts` + `VITE_ASSET_BASE_URL`; verified `dist/` has no `models/` or `catalog-previews/` and the gallery points at the base |
| Neon migration + seed | Blocked | `npm run db:seed` needs `DATABASE_URL` |
| Cloudflare deployment | Blocked | no token here; `wrangler deploy --dry-run` passes |

### Next

1. Apply the R2 upload and point `VITE_ASSET_BASE_URL` at the bucket/CDN root, then repeat the
   production asset check on the deployed origin (and confirm CORS/public access). The importer,
   previews, uploader and the build-time asset split are ready; only credentials are missing here.
2. Split the 1.7 MB imported catalog metadata into a lazily fetched JSON module to trim the initial
   client chunk on low-end phones.
3. Commission or author rigged, animated character models and clips; Kenney's available kits have
   no skeletons, so imported characters are static and deliberately limited to distant crowd LOD.
4. Add player-driven vehicles: vehicle physics, server authority, camera and collision handling. The
   catalogue metadata, enter/exit poses and passenger transit already exist to build on.
5. Expand the clothing catalog with new garment rig geometry (shoes, swimwear, outerwear) plus
   character-rendered previews; wire records through `shared/character.mjs`.
6. Mitred geometry for curved/angled wall corners.
7. Per-storey room outlines, atriums, animated stair traversal.
8. Broadcast storey with player presence so visitors render on the right floor.
9. Apply Neon migration/seed and upload previews to R2 once credentials exist; serve preview URLs
   from R2 in the Worker.
10. Physical-device validation of the storey controls, crowd LOD and HUD on Android phones/tablets.

---

## 11. Whole-building architecture — requirements (10 December 2026)

This section records the complete building requirements on top of the LoftLife Meridian (unified stack LL → 1 → 2 → 3–9 → R) and its
281 suites. The implementation plan, integration map, floor inventory, naming comparison, permission
matrix and test matrix are in
[docs/WHOLE-BUILDING-ARCHITECTURE.md](docs/WHOLE-BUILDING-ARCHITECTURE.md). Nothing in this section
is claimed as built.

### 11.0 Locked building design — 9 December 2026 (owner-approved)

- **Unified stack — LL → 1 → 2 → 3–9 → R:** one complete building blueprint — Lower Level, L1, L2, L3, L4, L5, L6, L7, L8, L9, then Roof. No conflicting layouts, duplicated destinations, or disconnected architecture. One building, one plan.
- **Footprint — square above and below, plus only in the middle:** Lower Level, L3–L9 and Roof are **huge and square, 124.0 m east–west × 124.0 m north–south**, covering the whole plus bounding box. **Only L1 and L2 are plus / cross-shaped** — one long north–south arm and one long east–west arm crossing in the centre, with the central gathering space and elevator bank at the crossing / centre. The square's four corners overhang empty space outside L1/L2, leaving four corners of covered empty space below — shade from the sun.
- **Lower Level (LL, formerly B1 / basement):** the Marketplace level, huge and square like L3–L9 and Roof. The name is Lower Level throughout this plan; B1 / basement is the old name for the same level.
- **L1 — five primary rooms:** Grand Atrium at the centre plus four wings — Fashion Wing, Dining Wing, Entertainment Wing and Lifestyle Wing. **All four wings are equal size: 44.0 m long × 36.0 m wide each.** Each wing has shops / destination rooms on both sides behind wall doors / storefronts, a central lounge in the middle, and generous clear circulation on both sides of the lounge — wide enough for a good amount of people at once. Per-room capacities are in the table below — the Grand Atrium alone holds 131.
- **Elevators back-to-back with the front desk:** the central elevator bank shares the same wall / core as the front desk / reception — the front desk faces the lobby on one side, the elevator doors face the central gathering space on the other side. Elevators are their own room / shell, with doors in the wall (§11.4).
- **Elevators — 4 per bank, 8 total:** two banks back-to-back in the central core from L2 up (was 6 total, ELEV-1 to ELEV-6). **Only the back-side bank (Bank A, the main L1 bank, 4 elevators) goes all the way up and down** — full range Lower Level through Roof. The **front-side bank (Bank B, 4 elevators) serves L2–L9 only** — no Lower Level, no L1, no Roof. Each elevator is essentially its own moving up-and-down room, **max 10 people per elevator**.
- **L2 — same plus footprint as L1, 2 wings only:** left wing = **Casino**, right wing = **Cannabis Lounge**; north arm = **Theatre**, south arm = **Nightclub** at the front — the south front window looks onto the Nightclub / nightlife, giving the front of the building a nice nightlife view. The centre covers the whole middle / atrium and the other wings and covers the north and south arms also, to keep the plus shape. The centre holds the gaming hall, arcade, live music venue, DJ stage / dance floor, social bar, event space and VIP lounge. Per-room capacities are in the table below — the Grand Atrium alone holds 131.
- **L2 taller than L1:** L2 is 12.0 m floor-to-floor, 10.2 m clear, versus L1 at 9.6 m floor-to-floor; L1 is already tall. Heights are from the Meridian Blueprint (master plan); the second-floor detail sheet states no metre height, and the master blueprint governs.
- **L3–L9 — elevators surrounded by rooms, lounge and chill around the floor:** on each of L3–L9 the elevators sit in the centre, surrounded by rooms, with lounge and chill / hangout stuff around the floor so players can hang out there if they choose. Per-floor amenities stay as hangout anchors: L3 Winter Garden, L4 Reading Library, L5 Fitness, L6 Sky Terrace, L7 Residents Kitchen, L8 Club Lounge.
- **Roof — Bank A only, bar + pool + lounge as one big room:** only the main elevator that runs from L1 (Bank A) can get to the Roof — no back-to-back elevators up there, Bank B does not go to the Roof. A bar sits back-to-back with that main elevator on the Roof, by the pool area, and the pool + bar + large lounge are all one big room for players to hang out.
- **Casino — free-chip only:** the Casino is free-chip virtual entertainment only — no real-money gambling, no cash in or out, no buying chips with real money. Gaming is virtual entertainment / multiplayer social gameplay only.
- **No stairs anywhere:** every floor change in the whole building is by elevator only — Lower Level, L1 to L2, the Theatre, and every venue and floor. This supersedes any earlier stair mentions in this plan (grand stairs, walkable stairs, stairwells).
- **Every place its own shell:** every independently enterable room, venue, shop and space is its own networked shell with doors closed; tap a door to load in. Spawn in and out through the same door entered — just inside on entry, just outside that same door on exit; never a default spawn.
- **Room rule — big walled halls, doors on the walls (owner-approved, 9 December 2026):** every space is its own separate room / location. Big public spaces are tall, open high-rise halls with a clear floor. Shops, venues, suites and other destinations are separate rooms entered through doors set into the hall's perimeter walls (storefronts / wall doors), **never freestanding boxes, kiosks or rooms-inside-a-room standing in the hall**. The only solid volumes allowed inside a hall are the **elevator bank cores at the centre**. Open furniture (lounge seating, planters) is fine. Hall shapes vary across the building — square, rectangle, octagon or circle — inside the footprints above. Walls and wall segments between the camera and the player fade / cut away at certain angles so the player is always visible, including curved and octagonal walls.
- **Elevators are walk-in rooms (owner-approved, 9 December 2026):** each elevator cab is its own room, entered through its door in the core wall. Inside, the player taps (or presses E on) the wall panel to open the floor menu, picks a floor, and the cab moves; the doors open onto the chosen floor. The panel menu never opens on its own. Bank ranges and the 10-person cap above apply; riders in the same cab see each other and ride together.
- **Per-level room layout under the room rule:** every public hall, wing and independently enterable destination is a separate networked room shell. They connect architecturally through real openings and wall-mounted doors, but visibility and occupancy remain isolated by shell. Players see only the shell they have entered.
  - **Lower Level:** one huge square public Marketplace hall with the Bank A core at the centre. Every shop / stall is a separate room entered through a storefront door built into the hall's perimeter wall. Keep the hall's floor open with seating; no freestanding shop structures.
  - **L1:** five distinct primary room shells: the Grand Atrium at the centre, plus four equal-sized open wings — Fashion, Dining, Entertainment and Lifestyle. The Atrium is its own room; each wing is its own room. Each wing contains its own destinations, with every shop / venue behind its own entrance built into the wing's perimeter walls. Keep the wings spacious and open, with an open lounge area and generous circulation; do not turn them into narrow corridors or freestanding enclosed boxes. The front desk shares a wall / core with Bank A as specified above. Every enclosed destination inside a wing is a separate room shell.
  - **L2:** the central public hall is its own room shell. The Casino (left), Cannabis Lounge (right), Theatre (north) and Nightclub (south/front) are each separate room shells, not parts of one shared shell. The gaming hall, arcade, live music venue, DJ stage / dance floor, social bar, event space and VIP lounge are each separate destination shells entered through doors built into the central hall's perimeter walls. Keep the central hall open around the elevator cores; no freestanding venue boxes.
  - **L3–L9:** each floor's public rectangular-loop hall is its own room shell, with central elevator cores, open gathering / lounge space and suite entrances built into the hall's perimeter walls. Every suite is its own room shell. Each floor amenity is also its own room shell entered through a wall opening / door off the public hall: L3 Winter Garden, L4 Reading Library, L5 Fitness, L6 Sky Terrace, L7 Residents Kitchen, L8 Club Lounge; L9 amenity remains undecided. Do not combine the public hall, suites and amenities into one shell.
  - **Roof:** one shared public Roof room shell containing the pool, large lounge and bar back-to-back with Bank A. Keep these together as one room; Bank A is the only elevator access. The four enclosed service rooms (changing rooms, restrooms, plant and store) are separate shells behind their own doors.
- **Per-room default capacities (owner-approved, 9 December 2026):** every shell has its own default capacity. The default comes from a category base (`SHELL_CAPACITY_BASE`), capped by the room's area at roughly one person per 1.8 m² (minimum 2, maximum 160), with explicit overrides (`SHELL_CAPACITY_OVERRIDES`) for the rooms in the table below. Capacity is enforced server-side on every transition — entry is refused at capacity, occupancy is shown, and the slot is released on exit. Registry totals: **495 shells, total capacity 9,695** — 487 plan spaces plus the eight shared lift cars (10 passengers each).

  | Level | Room | Default capacity |
  | --- | --- | ---: |
  | Lower Level | Market Promenade | 90 |
  | Lower Level | Metro Hall | 60 |
  | Lower Level | Market Arcade | 60 |
  | L1 | Grand Atrium | 131 |
  | L1 | Fashion Wing | 60 |
  | L1 | Dining Wing | 60 |
  | L1 | Entertainment Wing | 60 |
  | L1 | Lifestyle Wing | 60 |
  | L2 | Theatre | 160 |
  | L2 | Nightclub | 120 |
  | L2 | Event Space | 120 |
  | L2 | Gaming Hall | 100 |
  | L2 | Cannabis Lounge | 90 |
  | L2 | Music Venue | 80 |
  | L2 | Arcade Hall | 80 |
  | L2 | High-Limit | 60 |
  | L2 | Ent Bar | 60 |
  | L2 | Club Lounge | 50 |
  | L2 | VIP Lounge | 40 |
  | Roof | Roof (pool, bar and large lounge as one room) | 140 |

  Every other shell uses the category-base + area rule above; the full per-shell list is in `docs/meridian-shells.json`. Source of truth for numbers: `docs/meridian-shells.json`, generated from `shared/meridian-shells.mjs`.
- **Iso rule:** in iso / top-down view no ceiling shows, nothing hanging from the ceiling shows, and nothing on a gone wall shows; the only exception is third-person player mode.
- **Currency:** Yuanzi and Tongbao, two currencies; no MARKS, no rates invented. **M3:** no local save of rooms / clothes — guest outfits / rooms stay temporary. **D9:** food / drink only from shops in the building; vitals are restored by eating / drinking bought items only, no reload reset, no free refill.

### 11.1 One world, independent rooms

- Every enclosed space is one shell in the existing registry: suites, shops, restaurants, cafés,
bars, venues, amenities, private rooms, meeting rooms and every other room in the blueprint.
- The registry, presence fence, capacity, access rules, transitions and lifecycle are the existing
  systems (`shared/meridian-shells.mjs`, `shared/presence.mjs`, `server/realtime.mjs`). A second shell
  framework, a second player registry, duplicate location ids and per-room servers are not allowed.
- Room visibility is real: inside a room, the player's visible environment is that room. Nearest
  multiplayer rules apply to occupants of the same shell only. Camera tricks, hidden geometry or
  overlays are not a substitute for the transition.

### 11.2 Doors, entry and exit

- Doors are closed by default in walls. A tap on a usable door is a real network-location transition.
- The connection records `{ doorId, fromShell }`. Entry spawns just inside that door; exit spawns
  just outside the same door, back into the room the player came from.
- Rooms with several doors remember which door was used. Fixed default spawns are not acceptable.
- Refusals (locked, full, no access) keep the player in the previous shell and explain why.
- Disconnect clears the stored door. Door permissions are enforced on the server.

### 11.3 Circulation

- **L1** has five primary room shells: the Grand Atrium at the centre plus four equal-sized wings — Fashion, Dining, Entertainment and Lifestyle. The Grand Atrium is its own open room shell; each wing is a separate open room shell. Each wing is 44.0 m long × 36.0 m wide, with its own destinations along both side walls, an open lounge area and generous clear circulation. Every shop, restaurant, treatment room, event hall and other enclosed destination inside a wing is a separate shell behind a real door / storefront entrance built into that wing's perimeter wall. The five primary spaces remain architecturally connected, but players only see the shell they have entered. The central elevator bank sits back-to-back with the front desk / reception on the same wall / core: the front desk faces the Atrium / lobby side, and elevator doors face the central gathering space. Per-room capacities are in the table in §11.0 — the Grand Atrium alone holds 131.
- **L2** has a central public hall shell and four distinct destination room shells on the plus / cross footprint: Casino in the left arm, Cannabis Lounge in the right arm, Theatre in the north arm and Nightclub in the south / front arm. These four spaces are not part of the central hall shell. The central hall remains open around the elevator cores. The gaming hall, arcade, live music venue, DJ stage / dance floor, social bar, event space and VIP lounge are each separate destination shells, entered through doors built into the central hall's perimeter walls — never freestanding boxes. The south front window looks onto the Nightclub / nightlife. The Casino is free-chip virtual entertainment only — no real-money gambling, no cash in or out, no buying chips with real money. The Theatre is entered through a wall door and any level change inside it is by elevator only. L2 is taller than L1: 12.0 m floor-to-floor, 10.2 m clear, versus L1 at 9.6 m floor-to-floor (Meridian Blueprint, master plan; the second-floor detail sheet states no metre height). Per-room capacities are in the table in §11.0.
- **L3–L9** each have one continuous rectangular-loop public hall shell, a central open gathering space and central elevator cores. Suites and amenities open off the loop through doors built into its perimeter walls. Every suite is its own independent room shell; every floor amenity is also its own independent room shell. Lounge and chill / hangout furniture remains in the open public hall. Per-floor amenities: L3 Winter Garden, L4 Reading Library, L5 Fitness, L6 Sky Terrace, L7 Residents Kitchen, L8 Club Lounge; L9 amenity remains undecided. No side corridors, dead ends or split hallway shells.
- **Connections — elevators only, no stairs anywhere:** every floor change in the whole building is
by elevator only — Lower Level, L1 to L2, the Theatre, and every venue and residential floor. There are no
stairs, stairwells, stair doors or escalators in the building. This supersedes the earlier grand-stairs
and walkable-stairs wording in this plan. Roof access is by the main (Bank A) elevator only — Bank B does not go to the Roof.

### 11.4 Shared elevators

- **4 elevators per bank, 8 total** (was 6 total, ELEV-1 to ELEV-6). Two banks back-to-back in the central core from L2 up.
- **Back-side bank (Bank A, the main L1 bank, 4 elevators) goes all the way up and down** — full range Lower Level through Roof. **Front-side bank (Bank B, 4 elevators) serves L2–L9 only** — no Lower Level, no L1, no Roof.
- **Each elevator is essentially its own moving up-and-down room, max 10 people per elevator.**
- Each cab is a shared shell: one instance per car, never one per passenger.
- Server-side capacity, occupancy display, refusal at capacity, and slot release on exit and on
disconnect. Waiting players outside do not count.
- Shared state: passengers, current floor, direction, door state, floor requests, queue,
availability, movement state and cleanup.
- Outside panels offer UP and DOWN only. Inside panels offer per-player floor selection, shared
illuminated requests and the current floor.
- Movement, doors and the queue are server-authoritative. The module is `scripts/elevators/` (34
passing tests) and is **not integrated** until the registry, gateway and client wiring in the
architecture document are done.

### 11.5 Templates, furniture and saved layouts

- A small library of reusable default layouts exists for residential suites and other eligible rooms.
  Different room types have different defaults. Templates are starting points, assignable per room.
- Users with permission can move, rotate, place and remove furniture and decorations, then save. The
  room returns exactly as left, across sessions and devices.
- Placement respects room boundaries, item dimensions, collision, doorways and circulation. The
  server must validate overlap and door clearance, not only bounds.
- Layouts are stored per room in the existing persistence: `meridian_room_designs` for shells and the
  suite/world records for their owners. No fourth furniture store.
- Restore default reapplies the assigned template as a new revision. One room's change never edits
  another room.
- Occupants see the same arrangement, changes synchronize, conflicting edits are rejected by revision
  and permissions are enforced on the server.

### 11.6 Missing and renamed spaces

- Existing but renamed: Gift Shop → Gift Atelier; Pool Arrival → Lift Arrival; Social Bar →
  Nightlife Bar. Each needs a rename or sign-off.
- Missing: Convention Centre, halls A/B/C, four breakouts, two boardrooms, theatre (600), cinema,
  bowling, karaoke, esports, coworking, ballroom, chapel, and a Private Social Lounge.
- The Meridian Blueprint (master plan, 25 pages) and Second Floor Blueprint (4 pages) were supplied and updated 9 December 2026 with the locked L1/L2 layout in §11.0; the blueprint PDFs themselves are not uploaded to this repo. The QA PDF is not in this repo. The comparison is incomplete until the QA PDF is supplied, and no source document is claimed as reviewed beyond the blueprints named here.
- The missing spaces exceed the free floor area of the current envelope. Options (annex, new Lower Level
  area, fewer suites) need a product decision before any geometry work.

### 11.7 Camera, economy and platform

- Isometric view: no ceiling, no overhead fixtures, nothing hanging from the ceiling, walls hidden by camera angle, attached items hidden with their wall — nothing on a gone wall shows (no doors, frames, windows, pictures, signs, shelves or fixtures left floating). Avatar visible at every supported angle and zoom. Exception only: third-person player mode, where the ceiling is present.
- Third-person: ceiling present, camera stays inside the entered room, no view into neighbouring
  shells.
- Currency stays Yuanzi and Tongbao. MARKS is not reintroduced and no conversion rate is invented.
- Food and drink are bought in building shops, kept in inventory or room storage, and restore vitals.
  No free refill and no reload reset. Inventory persists.
- M3 — no local save of rooms / clothes: guest outfits / rooms stay temporary, no local save allowed.
- Casino: free-chip virtual entertainment only — no real-money gambling, no cash in or out, no buying chips with real money.

### 11.8 Verification state

- Verified in source only: suite, world and shell layout persistence; server-side suite and design
  permissions; shell-fenced presence; 34 lift module tests; 483-shell registry gate.
- Not verified: door-aware entry and exit in a browser, two-client furniture sync, layout restore on
  a device, lift multiplayer, iso ceiling and wall rules, ~360 px layouts, and the Android client.
- Blocked: the missing venues (blueprint), lift integration (registry patch), and the L1/L2 and
  hallway plan changes (decision).
- Note: §10's "Stairs as storey transitions" row and "animated stair traversal" item describe
  earlier implementation/status, not the approved design — the approved design (§11.0/§11.3) has
  no stairs anywhere, elevators only.

### 11.9 Decisions required before implementation

1. **D1 — decided 9 December 2026:** residential plan (L3–L9) is the rectangle loop with the elevators centred and surrounded by rooms, plus lounge / chill hangout around the floor (§11.3); the loop is the floor's public room shell.
2. **D2 — revised:** L1 and L2 use the approved plus footprint, but their public hall, each named wing / primary destination, and every independently enterable enclosed destination are separate room shells. L1 has the Grand Atrium plus four separate wings; L2 has its central public hall plus separate Casino, Cannabis Lounge, Theatre and Nightclub shells. Their exact layout and wall-entrance rules are in §11.0/§11.3.
3. **D3** Missing venues: annex, new Lower Level area, or fewer suites.
4. **D4** One furniture store: migrate suite items into shell layouts, or keep the legacy suite only.
5. **D5** Door entry replaces position-derived entry, including during migration.

No implementation starts on the affected areas until these are answered. Work stays on the current
branch: no merge to `main`, no deploy and no live test.
