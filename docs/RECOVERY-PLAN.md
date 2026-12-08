# LoftLife recovery plan

**Status:** approved 7 December 2026. Phase 1 is complete. Phase 2A/2B/2C/2D are implemented and
reviewed; the Phase 2 exit is still open on the remaining art-palette extraction, measured contrast,
and physical-device/two-client evidence. Phase 2 has not passed; Phase 3 has not started.

**Document authority.** This file owns requirements, decisions, architecture rules, phase order and
phase exit criteria. [ACCEPTANCE.md](ACCEPTANCE.md) owns per-requirement status and evidence.
[MASTER-ROADMAP.md](MASTER-ROADMAP.md) owns the work order from 8 December 2026 onwards: it turns
the phases below into dependency-ordered workstreams so an open evidence item on one phase no
longer stops unrelated work. The requirements, decisions and exit criteria in this file are
unchanged by that.
[DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) owns the visual specification and is rewritten to §3 in
Phase 2. [AUDIT-2026-12-07.md](AUDIT-2026-12-07.md) owns the pre-recovery baseline evidence.

This plan follows [`AUDIT-2026-12-07.md`](AUDIT-2026-12-07.md). It exists because the product is
not short of features; it is short of one coherent product. The goal is professional completion,
not new scope.

---

## 0. Operating rules

1. **Feature freeze.** No new systems until the foundation is consistent and verified. Work happens
   in the phases below, in order.
2. **One connected area at a time.** A phase is finished, tested and documented before the next
   begins. No parallel rewrites of the same surface.
3. **Preserve working systems.** The audit's §5 list is the protected set. Rewrites need a written
   reason and a replacement that passes the same tests.
4. **One source of truth per fact.** Numbers, coordinates, names, prices and rules are derived from
   modules, never restated by hand.
5. **No placeholder as delivery.** A hint is not an activity, a door to nowhere is not a room, and a
   screenshot is not a playtest.
6. **No silent scope changes.** If an approved requirement cannot coexist with another, it is a
   decision gate with options and consequences, not a quiet edit.
7. **Evidence before "done".** Every claim is Verified, Implemented-not-verified, Partial or Not
   implemented, with the command or session that proves it.
8. **Fix the cause.** Green gates are never obtained by weakening the assertion that caught the
   problem.

---

## 1. Decision gates

Four decisions were approved by the owner on **7 December 2026**. They are recorded here as the
controlling answers; any change requires a new written decision.

### G1 — The building footprint (blocks Phases 3–4)

**The conflict.** The approved interior plan is a **212 × 144 m** envelope (30,528 m²) with a
212 × 112 m lobby plate. The city plot is a single block of roughly **30 × 23 m** (~700 m²); the
current exterior spans **112.2 × 23.4 m** across three blocks. The interior is about 6.6× the
exterior. Both cannot be true. This is the single largest reason the building feels like two
different products.

**Why it happened.** The exterior was fitted to the available plot rather than the plan being
resolved against the city. The mismatch was documented instead of decided.

**Options:**

| Option | What it means | Cost | Consequence |
| --- | --- | --- | --- |
| **A. Preserve the building, re-site it (recommended)** | Move the Meridian to a parcel that can hold 212 × 144 m, using a 6 × 5 block parcel with the streets retained at grade beneath a podium/bridges. Keep the plaza/forecourt relationship and airport access by transit and taxi. | L | City placement, forecourt, taxi/transit coordinates and arrival copy change. The approved plan, 281 suites, drawings, maps and tests survive unchanged. |
| B. Preserve the site, re-plan the interior | Compress the programme into ~112 × 96 m plates (~16,100 m²/plate, still larger than most real resorts). | XL | Loses ~32% of plate area, invalidates the gallery/suite geometry, all 3D interiors, drawings, maps and many tests. Effectively a new building; also breaks 47 doors per floor on one spine. |
| C. Expand onto the airport/forecourt blocks | Take ~30 blocks, including airport campus land. | XL | Destroys the airport and transport district to fit the hotel. Not acceptable. |
| D. Keep the split | Current state. | 0 | Rejected: two incompatible buildings; the commission's central requirement fails. |

**Recommendation: A.** It is the only option that preserves every approved dimension and the
complete interior programme while keeping the city intact. The first task of Phase 3 is an
automated parcel-fit study, including traffic, transit, taxi, airport approach and sightline
checks. The chosen parcel is recorded in `shared/resort-architecture.mjs` so exterior, map and
arrival all derive from it.

**Decision (7 December 2026): Option A approved.** The 212 × 144 m building, its residential
capacity and its architectural plans are preserved. The replacement parcel must be a real parcel
**near the airport**, must **not take airport land**, and must **not shrink the building or the
interior programme**. The parcel-fit study is constrained to sites within or immediately adjacent
to the airport/transport district that satisfy those conditions.

**If A is rejected**, the fallback is B with an explicit written scope change to the approved
dimensions. It will not be attempted silently.

### G2 — Casino stakes (blocks Phase 6, slice 2)

The brief forbids real-money gambling. MARKS are virtual, but if MARKS can ever be bought with
money, wagering them is real-money gambling.

| Option | Description | Recommendation |
| --- | --- | --- |
| **A. Social casino** | Tables are playable with free, non-purchasable, non-convertible chips. No MARKS in or out, no cash-out, leaderboards only. | **Recommended** until economy and legal review exist |
| B. MARKS stakes | Wagers in MARKS with caps. | Only if MARKS is contractually non-purchasable and the economy is approved |
| C. No casino gameplay | Tables remain decorative. | Rejected: fails the brief's "working interactions" |

**Decision (7 December 2026): Option A approved.** Tables use free, non-purchasable,
non-convertible chips. They must be genuinely playable multiplayer games with scoring,
leaderboards and synchronized sessions, not animated props. This is Phase 6 scope.

### G3 — City access (blocks Phase 7)

The city is `restricted` by default: players and guests cannot reach the Meridian exterior, airport,
Threads or transit (`shared/world-access.mjs`).

| Option | Description | Recommendation |
| --- | --- | --- |
| **A. Open after Phase 7 verification** | Staff/beta during recovery; flip to `open` once the city walkthrough, two-client test and frame budget pass. | **Recommended** |
| B. Stay restricted | Keep the hotel-first product. | Rejected: contradicts the complete-experience requirement |
| C. Open immediately | Unverified city and performance. | Not recommended |

**Decision (7 December 2026): Option A approved.** The city stays restricted to staff and beta
testers during recovery. Public access opens only after the functionality, multiplayer and
performance checks in Phase 7 pass and the owner approves the change.

### G4 — Brand mark ownership (blocks Phase 2, brand step)

`docs/DESIGN-SYSTEM.md` states the logo is "Friendr's overlapping circles … from Markk's Friendr
brand". `plan.md` forbids imitating another product's protected identity. This needs an owner
decision, not a code change.

- **A.** Confirm the mark is owned by LoftLife/Markk and document the assignment.
- **B.** Author an original LoftLife mark and retire the borrowed framing.
- Recommendation: **B** unless A is already true in writing. The wordmark and palette can stay.

**Decision (7 December 2026): Option B approved.** Do not use the Friendr mark unless ownership is
confirmed in writing. Author an original LoftLife symbol in the established pink/lavender/blue LL
direction, keep the LoftLife wordmark and palette, and have the owner review the mark before it
replaces the current icons, favicon and social image. This is Phase 2 scope.

---

## 2. Target definition

The recovery is complete when these statements are true and evidenced:

- **One building.** The exterior envelope equals the plan envelope within 0.5 m; every one of the
  ten levels is reachable on foot or by lift; the arrival axis is the same inside and outside; the
  city map draws the real footprint.
- **One interior truth.** The suite scene implements `roomPlanFor` (entry, bathroom, wardrobe,
  sleeping, living, window); gallery floors connect; no duplicate amenity scenes.
- **One interface.** One menu, one dialog primitive, one control set, one type scale, one building
  name, one z-layer scale, AA contrast, safe-area-correct overlays on phone and tablet.
- **One interaction language.** Every visible anchor declares what it is; every flagship venue has
  at least one real, server-authoritative activity; hint-only elements are labelled as signs.
- **One truth in writing.** README, plan, maps, landing copy and every gate agree with the modules;
  `npm run verify` is the only gate and it is green.
- **Playable, not just present.** A new account, a returning resident and a guest can each complete
  a meaningful first session on desktop and phone; two clients see consistent floors and shared
  activity state.

---

## 3. Design system v2

The existing pink/lavender liquid-glass direction is good and stays. What changes is discipline:
one implementation of each idea, documented once.

### 3.1 Principles

1. **World first.** The HUD is bare text over the world; surfaces appear only when the player asks
   for them.
2. **Light to read, glass to play.** Menus and anything read up close use light aurora sheets;
   in-world controls and transient panels use night glass.
3. **Nothing neon.** Brand colour is pink → lavender → blue. Green is reserved for traffic signals
   and connection state; red/ember for destructive and invalid.
4. **One control, one behaviour.** A button looks and behaves the same everywhere; a close control
   is always 44 px and always in the same place.
5. **Phone is a first-class layout.** Every overlay fits 360 × 640 with browser chrome, honours
   safe areas and never traps the player.
6. **Motion is feedback, not decoration.** 160–320 ms, reduced-motion respected.

### 3.2 Tokens

Keep the existing `:root` palette and add the missing semantic tokens. No component may introduce a
raw hex outside the token file (enforced by `check:ui`).

| Group | Tokens |
| --- | --- |
| Brand | `--pink`, `--lav`, `--blue`, `--ll-gradient` |
| Ink | `--ink` (#111827), `--ink-muted` (≥4.5:1 on paper), `--ink-faint` (labels only, ≥4.5:1) |
| Surfaces | `--paper`, `--paper-aurora`, `--glass`, `--glass-strong`, `--night` |
| State | `--live`, `--ember`, `--warn`, `--ok` |
| Scrim | one value, `rgba(9, 12, 20, 0.7)`; the panel surface itself is 95–97% opaque |
| Lines | `--line`, `--line-strong` |
| Focus | `--focus-ring` (3 px, brand blue) |

### 3.3 Type scale

| Role | Size / line | Use |
| --- | --- | --- |
| Display | 40 / 1.05 | Landing, arrival |
| H1 | 28 / 1.15 | Screen titles |
| H2 | 20 / 1.3 | Section titles |
| Body | 16 / 1.5 | Default reading, inputs (prevents iOS zoom) |
| Body S | 14 / 1.45 | Dense lists, secondary copy |
| Caption | 12 / 1.4 | Metadata only |
| Mono | 12–14 | Figures, suite numbers |

Hard floor: **12 px** for any text a player must read; 9–11 px is removed. Tabular figures use
JetBrains Mono. Fraunces stays for place names; Quicksand for the wordmark; Plus Jakarta for UI.

### 3.4 Space, shape, depth

- Space scale: 4, 8, 12, 16, 24, 32, 48. No arbitrary margins.
- Radius: 12 controls, 18 cards, 24 sheets, full pills.
- Elevation: level 0 flat, 1 popover, 2 sheet, 3 dialog. One shadow per level.
- Z layers: world 0, HUD 100, popover 200, sheet 300, dialog 400, toast 500, system 600. No
  arbitrary `z-[…]`.

### 3.5 Components (one implementation each)

`Button` (primary, secondary, ghost, danger; sm 44 / md 44 / lg 52), `IconButton` (44 px target,
44/44/48 visual), `Field` (label, hint, error, 16 px input), `Segmented`, `Tabs`, `Card`, `ListRow`,
`Dialog`, `Toast`, `Notice`, `EmptyState`.

`Dialog` is the most important: variants `paper` (light aurora), `glass` (night), `plain`;
sizes sm 420 / md 560 / lg 760; below 640 px a full-width bottom sheet capped at `100dvh` minus
safe areas (a centred, internally scrolling panel on short landscape); internal scroll; 44 px
close; focus trap; Escape; scroll lock; `aria-modal`; one scrim token. The sheet, not a fixed
full-screen page, keeps the world visible on a phone while still fitting 320 × 568.

### 3.6 Rules

- No overlay is written with its own scrim, radius, close button or z-index.
- Every interactive target is ≥44 × 44 px.
- Contrast ≥4.5:1 for body, ≥3:1 for large text and icons; checked in the phase gate.
- Every screen has an empty, loading and error state.
- The admin console adopts the same primitives. If it needs density, it gets a documented compact
  variant, not a second skin.
- `docs/DESIGN-SYSTEM.md` is rewritten as this single spec; the conflicting section of
  `docs/HUD-REDESIGN.md` is folded in and the file becomes historical.

### 3.7 Migration rules

- Migrate by area, not by find-and-replace: auth/landing → shell → maps → shop/wallet/inventory →
  character → admin → build tools.
- Delete the old implementation in the same change that migrates its last caller.
- `check:ui` is a checked-in ratchet. It fails when a file grows its tiny-type, off-scale-type,
  raw-hex or arbitrary-z count, and fails unconditionally if the retired building name returns.
  The baseline after 2C/2D is: tiny type 0, off-scale type 0, arbitrary z 0, retired name 0, and
  223 legacy raw hex values in `src/components`, `src/hud`, `src/brand` and `src/platform`
  (avatar, map, material and scene drawing). Those 223 are recorded by domain in
  [COLOR-MIGRATION.md](COLOR-MIGRATION.md); the baseline may fall, never rise. The target remains
  no raw hex in UI chrome; the ratchet is how it is reached without weakening the gate.

---

## 4. Technical architecture v2

### 4.1 Layers

```
shared/     pure rules and data: no DOM, no three.js, no React
  ↓ consumed by
src/        presentation, scene composition, local input
server/     authority: identity, ownership, economy, doors, activities, presence
  ↕
shared/protocol (one event vocabulary, implemented by Node and the Worker)
```

### 4.2 Sources of truth

| Fact | Module |
| --- | --- |
| Levels, plates, spaces, cores, envelope, suite plans | `shared/resort-architecture.mjs` |
| Suite numbers, allocation, guest reserve | `shared/hotel-layout.mjs` |
| Door slots and stand points | `shared/hotel-door-geometry.mjs` |
| Navigation graph, map scenes, routes | `shared/building-map.mjs` |
| Door identity and permissions | `shared/doors.mjs`, `shared/door-interaction.mjs` |
| Interaction registry and rules | `shared/interactions.mjs` |
| Stair chain | `shared/stairs.mjs` |
| Currency, prices, wallets | `shared/finance.mjs`, server price table |
| City access | `shared/world-access.mjs` |
| City geometry and parcel | `src/game/cityLayout.ts` |
| Activities (new) | `shared/activities.mjs` + `server/activities.mjs` |
| Realtime events (new) | `shared/protocol.mjs` |

### 4.3 Invariants

1. **Envelope equality.** `validateArchitecture()` also checks that the exterior parcel and the
   plan envelope agree within 0.5 m, and that every level's plate fits inside it.
2. **Derived geometry.** Builders read cores, banks, plates, doors and entry points from modules.
   Literal coordinates are limited to decoration and must be labelled.
3. **Scene registry.** Each location declares `{ id, level, plan, entry, camera, interactables,
   mapScene }`. Common interactions (lifts, stairs, doors) are resolved from the registry, not from
   per-location branches.
4. **One interaction pipeline.** Every anchor declares `kind`: `door`, `seat`, `bed`, `lift`,
   `portal`, `shop`, `activity`, `media` or `sign`. `sign` is explicitly non-interactive and may
   never be the only content of a flagship venue.
5. **Server authority.** Doors, locks, suite ownership, economy, activity state and presence are
   server-owned. The client may predict movement only.
6. **One event vocabulary.** `shared/protocol.mjs` defines activity, presence, movement and chat
   events; Node and the Durable Object both implement it and share contract tests.
7. **No duplicated constants.** A number that exists in two places is a bug, including suite
   capacity, prices, level counts and building names.
8. **Docs derive.** README tables and the delivery report are generated or checked against modules;
   `docs:check` fails on a stale number.
9. **Size discipline.** No new module over 800 lines. Existing god-modules are decomposed only when
   a feature touches them, with behaviour-preserving extractions.
10. **Every advertised system has a test or a manual evidence entry.** A README claim with neither
    is removed.

### 4.4 Activity architecture

This is the missing layer that turns venues into places.

- `shared/activities.mjs` — definitions: id, venue, players (min/max), phases, legal actions,
  scoring, deterministic seed, reward policy (`none` by default), reconnect and timeout rules.
- `server/activities.mjs` — sessions keyed by venue and id; authoritative state machine; validates
  every action; broadcasts diffs over the shared protocol; persists results only.
- Client — `src/hud/activities/<game>.tsx` overlays; renders server state, never decides outcomes;
  one shared join/leave/ready/spectate shell; touch controls equal to keyboard.
- First three slices: **arcade cabinet** (solo skill, server-scored), **blackjack table**
  (2–5 players, social chips per G2), **bowling lane** (1–4 players, timing skill). No fourth
  activity until these are verified with two clients and on a phone.

### 4.5 Verification gates

Add one command, `npm run verify`, that runs and fails on any of:

```
tsc --noEmit
node --test server/test/*.test.mjs
vite build
check:city, check:hotel, check:worlds, check:transit, check:character,
check:creator, check:cast, check:finance, assets:check
check:meridian   (new: envelope, reachability, entry points, scene registry)
check:ui         (new: tokens, type floor, z layers, 44 px targets)
docs:check       (new: numbers and names agree with modules)
```

`check:hotel` is rewritten to derive its expectations from the modules rather than restating a
second contract. It is added to `verify` on day one of Phase 1.

---

## 5. Phases

Sizes are relative (S < M < L < XL), not calendar promises.

### Phase 0 — Decisions (this document)

**Exit:** G1–G4 answered in writing. No code.

### Phase 1 — One truth and green gates (S)

**Status: complete (7 December 2026).**
**Depends on:** none.
**Scope:**

1. Rewrite `scripts/check-hotel-airport.mjs` to assert derived facts: 10 levels, 47/46 door slots,
   281 suites, preserved ranges, allocation order read from `hotel-layout`. No literal second
   contract.
2. Add `npm run verify` and wire every existing `check:*` into it; make it the release gate.
3. Correct README, `plan.md`, `docs/MAPS-NAVIGATION.md` §14, landing copy and the Meridian docs:
   10 levels, 281 suites, MARKS only, one building name. Archive superseded docs under
   `docs/archive/` with a dated banner.
4. Add `docs/ACCEPTANCE.md`: the 19 delivery sections as a living checklist of
   Verified / Implemented-not-verified / Partial / Not implemented with evidence links.
5. Add `docs:check` for the numbers that must never drift (levels, suites, capacity, currency).

**Exit criteria:** `npm run verify` exits 0; `rg` finds no "65 suites", "nine-level", "seven
floors", "Yuanzi" or "Tongbao" outside archived docs; every gate is reachable from one command.
**Verification:** the commands above, with their output recorded in the acceptance file.

### Phase 2 — Design foundation (M)

**Depends on:** Phase 1.
**Status: implemented, exit evidence open.** 2A, 2B, 2C and 2D are complete. The phase exit is
still open on the remaining art palettes, measured contrast, and physical-device/two-client
evidence, so Phase 3 remains blocked.

- **2A — foundation (complete):** tokens, 12 px type floor, 100–600 z layers, one scrim, one
  `Dialog`, the control set, `check:ui` in `verify`, the brand rename, the original-mark candidates,
  the real-component UI lab and the six-viewport browser evidence.
- **2B — lift and door (complete):** lift, door actions, keycard terminal and doorbell migrated to
  the shared dialog and tokens with their logic preserved.
- **2C — remaining overlays (complete):** travel, taxi, airport, maps, directory, shop, wallet,
  inventory, bank, character, room settings, sync conflict, worlds, player card, admin and world
  studio use `Dialog`. `TravelTransition` remains a full-screen system state, not a dialog. The
  persistent HUD sheets are listed separately in `COLOR-MIGRATION.md`.
- **2D — one menu and final gate (complete):** `WorldMenu` is deleted; `GameMenu` owns map, world,
  manage, controls and leave. The hex baseline fell from 305 to 223 with a written migration plan,
  and the six-viewport interaction suite and full gate were re-run.

**Scope:** tokens and type scale; `Dialog`, `Button`, `IconButton`, `Field`, `Segmented`, `Toast`;
z layers; safe areas; contrast; collapse `WorldMenu` into `GameMenu` (keeping its minimaps); one map
entry; unify the building name through `BUILDING_NAME`; migrate auth, landing, lift, door, travel,
shop, wallet, inventory, character and admin surfaces; author an original LoftLife mark and retire
the borrowed symbol after owner review; rewrite `DESIGN-SYSTEM.md` as the single spec; add
`check:ui`.

**Exit criteria:** one menu and one dialog implementation mounted; `check:ui` green; no raw hex,
9–11 px body text, arbitrary z-index or sub-44 px target in shipped components; six viewport
screenshots (desktop, laptop, tablet portrait/landscape, phone portrait/landscape) with no overflow
or clipped close control; contrast AA on every sheet. At 7 December 2026 the menu, 44 px targets,
six-viewport containment and `check:ui` pass; 223 art-palette values remain and contrast is not yet
measured with a meter, so this criterion is not claimed as passed.
**Preserve:** the glass HUD, `.ll-paper` auth flow, palette, reduced-motion support.

### Phase 3 — Meridian structure (L)

**Depends on:** G1, Phase 1.
**Scope:** execute the approved G1 (parcel near the airport, no airport land, building unchanged);
run the parcel-fit study; derive the exterior from the plan (plates, wings, cores, heights); rebuild
massing, streets-at-grade podium/bridges, arrival axis, lit soffit, materials and signage; make the
suite scene consume `roomPlanFor`; connect the rear gallery; fix the restroom stand point; generate
lift banks from `CORES`; delete the orphaned duplicate amenity scenes; add `check:meridian`
(envelope, every space reachable, every entry inside walkable area, every level served).

**Exit criteria:** envelope test green; browser walk from the plaza through the lobby, B1, L2, one
gallery floor, a suite and the rooftop without teleporting through geometry; exterior hero,
arrival, aerial and night screenshots reviewed in a real browser; the two `todo` circulation tests
pass and are un-marked; no duplicate amenity scene is constructed.
**Metrics:** exterior draw calls and triangles recorded; first frame and steady frame on the
available renderer, labelled as software if that is all we have.

### Phase 4 — Circulation and wayfinding (M)

**Depends on:** Phase 3.
**Scope:** lifts answer in every scene that draws one, including B1 and L2; escalators become a real
transition with ride feedback; stairs either walk or are presented honestly as landing transitions;
fix the numeric/string B1 contract; add B1 to presence and map level; make the menu map draw the
actual floor; draw the three-wing footprint and portal on the city map; make map travel respect
circulation (or label it as travel); derive scene entries from the registry.

**Exit criteria:** a transition matrix (10 levels × lift/stairs/escalator × desktop/touch) is filled
in; automated checks cover the level contract and presence floor; two clients on different floors
and in different suites never see each other; the city map matches the built footprint.
**Verification:** browser + two-client run; screenshots of map, lift and B1.

### Phase 5 — First session and lobby as destination (M)

**Depends on:** Phases 3–4.
**Scope:** an arrival beat that respects suite spawn (welcome, suite number, "the lobby is a lift
ride away"), a first-visit orientation that teaches movement and interact without a modal wall, and
a real lobby experience (concierge/check-in, directory, keycard, stay information). No forced
roleplay; no NPCs inside.

**Exit criteria:** three scripted playthroughs (new account, returning resident, guest) on desktop
and phone, each reaching a meaningful interaction in under 60 seconds with no dead end; screenshots
and timings recorded in the acceptance file.

### Phase 6 — Activity framework and three vertical slices (L)

**Depends on:** G2, Phases 4–5.
**Scope:** implement `shared/activities.mjs`, `server/activities.mjs`, the shared protocol events
and the client shell; ship arcade, blackjack and bowling as complete slices; replace those venues'
hint anchors; keep `sign` anchors only for deliberate signage.

**Exit criteria:** each slice has a one-page rules doc, automated rule tests, join/leave/reconnect
handling, mobile controls, and a two-client session recorded. No reward or currency rule ships
without an approved design. Venues with a slice no longer display a hint-only prompt.

### Phase 7 — City life and venue content (L)

**Depends on:** G3, Phases 4 and 6.
**Scope:** either re-wire `cityTraffic` and `cityCrowd` into the city scene or remove them and every
claim that advertises them; open city access per G3; give the airport, Threads, plaza, transit and
nightlife real interactions; publish the interaction coverage matrix.

**Exit criteria:** city walkthrough with two clients; traffic and crowd visible (or honestly
removed); frame budget respected on the target tier; coverage matrix shows every major destination
with at least one real interaction.

### Phase 8 — Mobile and performance (M)

**Depends on:** Phases 6–7.
**Scope:** split the 2.99 MB / 1.65 MB entry chunks; lazy-load Three and the catalog; texture and
draw-call budgets; adaptive tiers; a full touch pass over every flow added in Phases 2–7.

**Exit criteria:** measured cold start and interaction timings on every available profile; initial
route within the agreed gzip budget; no overflow or unreachable control at 360 × 640, 390 × 844,
820 × 1180, 1024 × 768 and landscape; limitations (software rasteriser, no physical device)
stated.

### Phase 9 — Delivery and acceptance (S)

**Depends on:** all phases.
**Scope:** regenerate the Meridian delivery report from evidence; complete
`docs/ACCEPTANCE.md`; screenshots; known limitations; PR with logical commits; no claim that is not
in the evidence.

**Exit criteria:** every one of the 19 delivery sections is classified with a link to its proof;
`npm run verify` green; owner acceptance recorded.

---

## 6. Dependency graph

```
G1 ─┐
G2 ─┼─► Phase 1 ─► Phase 2 ─┐
G3 ─┤                       ├─► Phase 3 ─► Phase 4 ─► Phase 5 ─► Phase 6 ─► Phase 7 ─► Phase 8 ─► Phase 9
G4 ─┘                       │                                     ▲
                            └───────────── (brand step) ───────────┘
```

Phase 2 must finish before Phase 3's visual review so the HUD and overlays being judged are final.
Phase 6 cannot start before circulation is correct, because an activity a player cannot reach is
not an activity.

---

## 7. Verification protocol

Every phase ends with the same evidence, recorded in `docs/ACCEPTANCE.md`:

1. `npm run verify` — exit code and summary.
2. **Browser matrix**, in a real browser on the available renderer:
   desktop 1440 × 900, laptop 1280 × 720, tablet 1024 × 768 and 820 × 1180, phone 390 × 844 and
   360 × 640, plus 844 × 390 landscape.
3. **Playthrough**, not inspection: the phase's user journey performed start to finish, with
   screenshots at each meaningful state.
4. **Two clients** for anything presence, door, lift, activity or social; different floors and
   different suites must not merge.
5. **Console and network** clean of errors during the journey.
6. **Performance**: first frame, steady frame, draw calls and bundle size, with the renderer named.
7. **Docs updated in the same change**: status, acceptance row, known limitation.

No phase is "done" on compile success, unit tests alone, or a single screenshot.

---

## 8. Definition of done

A **feature** is done when it works on keyboard/mouse and touch, has a clear prompt, feedback and
exit, handles permissions/disconnect/invalid state, is authoritative for shared state, has
automated coverage for its rules, and has a manual acceptance record where a device or second
client is required.

A **destination** is done when its geometry and entrance fit the world, players can enter and
navigate it, it has at least one real interaction or a deliberate social purpose, it performs on the
target tier, and its multiplayer/permission behaviour is verified.

A **phase** is done when every exit criterion above is evidenced, `verify` is green and the
documentation matches the code.

A **release** is ready when the acceptance file has no "Implemented, not verified" row without a
stated reason, and the owner has signed the delivery report.

---

## 9. Risks

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| The parcel study changes the city layout more than expected | Medium | The G1 decision is recorded; the study validates traffic, transit, airport approach and sightlines before geometry moves |
| Re-siting breaks airport/transit | Medium | Automated parcel-fit and route checks; validate before moving geometry |
| Activity scope creep | High | Three slices only; each must be signed off before the next |
| Design migration touches every file | High | Area-by-area migration with the old implementation deleted in the same change; `check:ui` prevents regression |
| Two realtime authorities drift | Medium | Shared protocol module + contract tests in Phase 4/6 |
| God-modules resist change | High | Behaviour-preserving extraction only when a phase touches them; no big-bang rewrite |
| No GPU/real device in this environment | High | Label software measurements; keep a manual device checklist for the owner; never claim a hardware result |
| Documentation drifts again | Medium | `docs:check` in `verify`; one current status page; archive the rest |
| A later decision invalidates completed geometry | Low | Decisions are recorded in the plan and acceptance file; changes require explicit owner approval |

---

## 10. Explicitly out of scope

- Removing features or shrinking the building, suites, levels or programme.
- New gameplay systems beyond the three activity slices.
- Custom uploaded assets, real-money purchases, payouts, or economy redesign.
- Unity/Android native clients, vehicles, TURN relay, load testing.
- Production deployment or data migration.
- Replacing the working street grid, catalog, economy, auth or realtime foundations.
- Cosmetic restyling for its own sake.

---

## 11. Immediate next actions

Phase 1 is complete and `npm run verify` is green. Phase 2A/2B/2C/2D are complete; the remaining
Phase 2 exit work is:

1. Extract the 223 art-palette values by domain as planned in `COLOR-MIGRATION.md` (character 89,
   maps 88, materials 21, scene/vitals 11, brand/platform 12, commerce fallback 2).
2. Measure contrast AA on every sheet rather than relying on visual inspection.
3. Complete the device matrix: Android and Windows shell, Safari/Firefox, 360 × 640, 820 × 1180,
   and a two-client door/lift run.
4. The owner reviews the mark candidates; only then wire the chosen mark into the icons, favicon,
   PWA manifest and social image.
5. Re-run `npm run verify` and the full browser suite, update `ACCEPTANCE.md`, and only then close
   Phase 2.

No geometry work starts until Phase 2 closes. The G1 parcel study is Phase 3 work, after the design
foundation is consistent and verified.
