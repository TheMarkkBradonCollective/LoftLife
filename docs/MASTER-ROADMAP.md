# LoftLife master roadmap

**Status:** created 8 December 2026, on the merge of `feat/meridian-exterior` into `main`.
**Owner:** the owner has delegated day-to-day sequencing. Work proceeds in the order set here
without a separate approval for each task.

**Document authority.** [RECOVERY-PLAN.md](RECOVERY-PLAN.md) keeps the requirements, rules,
architecture constraints and the four approved decisions (G1–G4). [ACCEPTANCE.md](ACCEPTANCE.md)
keeps per-requirement status and evidence. **This file owns the work order and the current status
of every remaining item.** Where the phase sequence in RECOVERY-PLAN §5 and the next-action list in
§11 disagree with this file, this file is the order of work; no approved requirement or decision is
changed by it.

---

## 1. Operating rules (replace "phase exit blocks everything")

1. **Dependency order blocks; phase exits do not.** A workstream starts when the workstreams it
   depends on have produced their *structural* output. An open cosmetic or evidence item (a raw
   hex value, an unmeasured contrast ratio, a missing physical-device screenshot) never blocks
   structural work; it runs in the parallel hygiene tracks in §7.
2. **One surface at a time.** Two workstreams may run in parallel only when they touch disjoint
   files. Anything sharing `shared/resort-architecture.mjs`, `src/App.tsx` or the HUD primitives
   runs sequentially.
3. **Ask only for product decisions.** Money, player access, brand identity and irreversible data
   moves are owner decisions. Engine, geometry, sequencing and code design are not.
4. **No feature is "done" on a compile, a unit test or a screenshot.** The four statuses below are
   used everywhere, and a claim names its command or session.
5. **Fix the cause.** A gate is never turned green by weakening the assertion that caught the
   problem. No test is deleted, skipped or marked `todo` to unblock work.
6. **Nothing is removed to make integration easier.** Phase 1 and Phase 2 work (one truth gates,
   one dialog, one menu, the design tokens) is the foundation and is protected.
7. **Every workstream ends with the same evidence:** `npm run verify` exit code, the acceptance row
   it moves, and — where the item is player-facing — a running-client session on desktop and phone.

| Status | Meaning |
| --- | --- |
| **Verified** | Exercised in a running client (two clients or a device where relevant), evidence linked. |
| **Implemented, not verified** | Code and tests exist; player-facing behaviour not exercised. |
| **Partial** | Some of the requirement is real; named gaps remain. |
| **Not implemented** | No working implementation. |

---

## 2. Decisions that stand (approved 7 December 2026)

These are not reopened by this roadmap. Full text in RECOVERY-PLAN §1 and ACCEPTANCE §3.

| Gate | Decision | Binding constraint on this roadmap |
| --- | --- | --- |
| **G1** | Preserve the 212 × 144 m building and its plans; re-site it to a fitting parcel near the airport. | The parcel must not take airport land and must not shrink the building or its programme. Every exterior, map and arrival coordinate derives from the chosen parcel. |
| **G2** | Social casino: free, non-purchasable, non-convertible chips. | Real multiplayer games with scoring, leaderboards and synchronized sessions. No currency stakes, no cash-out, no reward economy. |
| **G3** | City access opens only after the city verification passes. | Staff/beta during recovery; public flip is an owner decision after functionality, multiplayer and performance evidence exists. |
| **G4** | Original LoftLife mark; the Friendr mark is not used. | Two candidates are staged; the owner picks one before it is wired into icons, favicon, PWA manifest or social image. Until then the current mark stays. |

---

## 3. Baseline at merge (8 December 2026)

Taken on the exact merged tree, not on a branch description.

| Check | Result |
| --- | --- |
| `npm run verify -- --fast` | 12/12 steps pass (typecheck, docs, UI, city, Meridian/airport, worlds, transit, character, creator, cast, finance, acceptance) |
| `npm test` | 542 tests, 542 pass, 0 fail, 0 `todo`; the two formerly-todo circulation tests in M2.3/M2.4 are now real gates |
| `npm run build` | pass; entry chunks 3.05 MB and 1.57 MB before gzip (split in M10) |
| `npm run assets:check` | pass; 502 catalog previews and 1,676 Kenney models validated |
| `discord-bot` `npm test` | 125/125 pass |
| `npm run check:docs` | pass; current documents agree with `shared/hotel-layout.mjs` and `BUILDING_NAME` |
| Phase 1 and Phase 2A–2D work | present on `main`: `scripts/verify.mjs`, derived hotel gate, `docs/ACCEPTANCE.md`, tokens, one `Dialog`, one `GameMenu`, `check:ui` ratchet, six-viewport captures |

Known defects carried into the roadmap, all reproduced or encoded in the suite:

- the city footprint does not express the 212 × 144 m plan (G1 is decided but not executed);
- the 3D suite scene builds one fixed room shell instead of `roomPlanFor(number)`;
- B1 and L2 do not offer a working lift, and B1 presence/map travel are incomplete;
- flagship venues (casino, arcade, bowling, shops) are anchors and prompts, not playable activities;
- the ambient city traffic and crowd modules are not wired into the rendered city.

---

## 4. The one work order

Dependency arrows are real: an item may not start before every item it points from has landed its
structural output. "Structural output" means the module, geometry or API that the dependent item
consumes — not its full evidence set.

```
M0 Integration ─► M1 Structure ─► M2 Suites ─► M3 Circulation ─┬─► M4 Ten levels ─► M5 Activities ─► M6 First session
                                                               │                                   │
                                                               └───────────────► M8 Sync ◄─────────┘
M7 City access ─ depends on M3 + M5 + M8 ─────────────────────►│
M9 Characters ─ parallel (protected; no dependency) ───────────┘
M10 Mobile & performance ─ after M4 + M5 + M7
M11 Delivery ─ after all
```

| ID | Workstream | Depends on | Status | Why here |
| --- | --- | --- | --- | --- |
| **M0** | Integration and honest baseline | — | **Verified** (8 Dec 2026) | One merged tree and one green gate before anything moves. |
| **M1** | Meridian structure, exterior and parcel (G1) | M0 | Partial | One building is the premise of every other item; the exterior and the plan must be the same object. |
| **M2** | Real 3D residential suites | M1 | Partial | The suite is the product; 281 of them currently share one generic shell. |
| **M3** | Circulation: lifts, stairs, escalators, all ten levels | M1, M2 | Partial | An activity a player cannot reach is not an activity. |
| **M4** | Ten levels of content | M3 | Partial | B1 marketplace, L1 lobby, L2 casino, L3–8 residences, L9 rooftop each become a destination. |
| **M5** | Activity framework and playable venues (G2) | M4 | Not implemented | Turns the casino, arcade, bowling and shops from prompts into games. |
| **M6** | First session and the lobby as a destination | M3, M4 | Partial | A new account, a returning resident and a guest each need a first 60 seconds. |
| **M7** | City access and city life (G3) | M3, M5, M8 | Partial | Public city access is the last gate before the world is whole. |
| **M8** | Multiplayer synchronization hardening | M3 (continues through M5) | Implemented, not verified | Every shared surface added in M4–M7 must agree across two clients. |
| **M9** | Character systems | — | Verified core, Partial edges | Already strong; protect it and close the remaining mobile and NPC gaps. |
| **M10** | Mobile support and performance | M4, M5, M7 | Partial | Measure after the content exists, not before. |
| **M11** | Delivery and acceptance | all | Not started | The final report is generated from evidence. |

---

## 5. Workstream detail

Each item lists **scope**, **done when** (the checkable exit) and **current truth**. Items are
ordered inside the workstream; work top to bottom.

### M1 — Meridian structure, exterior and parcel (G1)

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M1.1 | Parcel-fit study for a near-airport site that satisfies G1 | A scripted study in `scripts/` scores candidate parcels on envelope fit (212 × 144 m), airport approach, transit/taxi access, sightlines and street retention; the chosen parcel id is recorded once in `shared/resort-architecture.mjs` | **Not implemented.** The city still hosts the Meridian as three wings across three blocks; there is no `parcel` export |
| M1.2 | Envelope equality invariant | `validateArchitecture()` fails when the exterior parcel and `BUILDING_BOUNDS` differ by more than 0.5 m, or when a plate leaves the envelope | **Not implemented**; the function checks composition, level count and suite plans but not the city envelope |
| M1.3 | `check:meridian` gate | A new script asserts envelope equality, every level reachable, every space inside a walkable area, every entry point valid, every level served by a core, and suites planned from `roomPlanFor`; wired into `npm run verify` | **Partial** (8 Dec 2026): `scripts/check-meridian.mjs` is in the gate and checks levels, plates inside the envelope, lift service, suite plans, door slots and lobby stand points. Envelope-vs-city-parcel equality and walkability of every entry wait on M1.1/M1.2 |
| M1.4 | Exterior massing derived from the plan | `src/game/meridianExterior.ts` (or the current builder) reads plates, wings, cores and heights from the module: no literal massing coordinates | **Partial.** The current three-wing precinct is hand-fitted to blocks; plates and cores exist in the module but are not the source of the city geometry |
| M1.5 | Arrival axis, lit soffit, materials, signage | The exterior hero, arrival, aerial and night views are reviewed in a running client; signage names the building from `BUILDING_NAME` | **Partial**; the precinct exists and is branded, but not derived and not reviewed against the plan |
| M1.6 | City map draws the real footprint | The city map portal, footprint and walkable edge come from the same parcel data as the exterior | **Partial**; the map marks the Meridian but draws three wings |

**Exit for M1:** M1.1–M1.3 all pass in `verify`; one browser walk from the plaza to the lobby
without teleporting through geometry; the plan and the exterior report the same footprint.

### M2 — Real 3D residential suites

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M2.1 | Suite scene consumes `roomPlanFor(number)` | `src/game/roomBuilder.ts` builds entry, bathroom, wardrobe, sleeping, living and window from the plan, at the plan's dimensions, for every suite number | **Partial.** The builder constructs one fixed shell; `roomPlanFor` is consumed by maps and the directory, not by the 3D room |
| M2.2 | Every suite type renders | `SUITE_TYPES` (standard, corner, accessible, penthouse) each have their plan built and are reachable in play | **Partial.** Six plan suite types (`SUITE_TYPES`) now get distinct feature wall, ceiling, curtains, rug and pendant sets (`src/game/suiteStyles.ts`); room layouts are still one shell |
| M2.3 | Rear gallery link | The four residential gallery plates are walkable end to end; the test in `server/test/door-interaction-regression.test.mjs` is un-marked and passes | **Verified** (8 Dec 2026; marker removed, test gates the build) |
| M2.4 | Restroom stand point | The shared restroom door stand point sits on the hall side; its test is un-marked and passes | **Verified** (8 Dec 2026; marker removed, test gates the build) |
| M2.5 | Duplicate amenity scenes removed | One lobby, one marketplace, one casino, one rooftop scene instance; no orphaned duplicate builder | **Partial**; verify and delete orphans found |

**Exit for M2:** zero `todo` tests in the suite; two clients in different suites see their own room
plan and not the other's; a suite's dimensions match the module.

### M3 — Circulation: lifts, stairs, escalators, ten levels

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M3.1 | Lifts answer in every scene that draws one | `ElevatorPanelModal` is reachable from B1, L2, every gallery and the rooftop; travel respects the floor contract ('L' \| 'B1' \| 2–9) | **Partial.** The panel serves all stops from the lobby and suites; B1 and L2 have no working lift entry |
| M3.2 | B1 level contract | Presence, map level and scene lookup all treat B1 as floor 0 consistently (no numeric/string split) | **Partial** |
| M3.3 | Escalators are a real transition | Escalator rides between L1 and L2 have feedback and state, not a door in disguise | **Partial** |
| M3.4 | Stairs walk or say what they are | Stair chain either moves the player or is presented honestly as a landing transition | **Partial** |
| M3.5 | Transition matrix | A filled matrix: 10 levels × lift / stairs / escalator × desktop / touch | **Not implemented** as a record |
| M3.6 | Scene registry | Each location declares `{id, level, plan, entry, camera, interactables, mapScene}` and common interactions resolve from it | **Partial**; entries exist per scene, the registry is not the single resolver |

**Exit for M3:** every level reachable on foot or by lift from the lobby; two clients on different
floors never merge; the map's floor matches the built floor.

### M4 — Ten levels of content

| Level | What "done" means | Current truth |
| --- | --- | --- |
| **B1 Marketplace** | Shops have tenancy, a browse/buy flow in Yuanzi and Tongbao, at least three distinct storefronts with real stock, and a directory that matches | **Partial.** 50 spaces built; `ShopModal` and the currency ledger work; most marketplace anchors are prompt-only and tenancy is not modelled. **Finish (8 Dec 2026, PR #121):** every shop has a themed floor, lit fascia, bronze portal, stocked back wall and an opening onto its concourse; food hall stalls, arcade, loading dock and a metro departures board are dressed |
| **L1 Grand Lobby** | Concierge/check-in, directory, keycard terminal, lobby bar and restroom all work; the lobby is a destination, never the spawn | **Partial.** Geometry and several interactions exist; no check-in flow, little to do |
| **L2 Casino & entertainment** | Playable blackjack, arcade and bowling in M5; sky bar and nightclub have at least one real interaction | **Not implemented** as gameplay. **Finish (8 Dec 2026, PR #121):** gaming hall with felt tables, slot banks and a high-limit salon (social chips only), nightclub dance floors and DJ booth, music stage, competition arena and VIP salons are built and prompt-interactive |
| **L3–L8 Residences** | Galleries connected (M2.3), 281 suites planned and enterable, suite ownership and guest doors correct | **Partial.** Galleries have a travertine runner, coves and sconces; each floor has its own amenity (winter garden, library, fitness, sky terrace, kitchen, club lounge) |
| **L9 Rooftop** | Pool, bar and view deck with real interactions; lift and stairs arrive there | **Implemented, not verified.** Teak decks, cabanas with daybeds, sky garden, fire-pit terrace, festoon lights, event truss and lit fascias added 8 Dec 2026 |

**Exit for M4:** every level has at least one real, server-authoritative interaction and one reason
to return; the interaction coverage matrix in `docs/INTERACTIONS.md` is completed.

### M5 — Activity framework and playable venues (G2)

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M5.1 | `shared/activities.mjs` + `server/activities.mjs` | Definition and authoritative state machine exist: players, phases, legal actions, scoring, deterministic seed, reconnect/timeout, reward policy `none`; contract tests for both runtimes | **Not implemented** |
| M5.2 | Shared protocol events | Activity join/leave/ready/action/state events join the existing one event vocabulary and are implemented by Node and the Worker | **Not implemented** |
| M5.3 | Client shell | One join/leave/ready/spectate overlay; touch controls equal to keyboard; renders server state only | **Not implemented** |
| M5.4 | Arcade cabinet (slice 1) | Solo skill game, server-scored, leaderboard, mobile controls | **Not implemented** |
| M5.5 | Blackjack table (slice 2) | 2–5 players, free non-purchasable chips per G2, synchronized rounds, leaderboard | **Not implemented** |
| M5.6 | Bowling lane (slice 3) | 1–4 players, timing skill, synchronized lanes | **Not implemented** |
| M5.7 | Casino-style extensions | Roulette and poker variants reuse M5.1 without new money rules | **Not implemented** |

**Guardrail:** no chip, score or activity outcome may enter the Yuanzi/Tongbao ledger. Chips are not
purchasable and not convertible; that is the G2 constraint, tested at the ledger boundary.

**Exit for M5:** three slices complete with rules docs, rule tests, reconnect handling, mobile
controls and a recorded two-client session each.

### M6 — First session and the lobby as a destination

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M6.1 | Arrival beat | Spawn in the assigned suite with welcome, suite number and "the lobby is a lift ride away" | **Partial** |
| M6.2 | First-visit orientation | Teaches move and interact without a modal wall; dismissible and never repeats | **Partial** |
| M6.3 | Three scripted playthroughs | New account, returning resident, guest — each reaching a real interaction in under 60 s on desktop and phone, timings recorded | **Not implemented** as evidence |

### M7 — City access and city life (G3)

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M7.1 | City walkthrough with two clients | Exterior, airport, Threads, plaza and transit all reachable and consistent between clients | **Not implemented** as evidence |
| M7.2 | Traffic and crowd either wired or removed | `cityTraffic`/`cityCrowd` are visible in the rendered city, or deleted with every claim that advertises them | **Partial.** Modules exist; not wired into the rendered city |
| M7.3 | Venue interactions | Airport, Threads, plaza, transit and nightlife each have at least one real interaction | **Partial** |
| M7.4 | Interaction coverage matrix | Published: every major destination with its real interaction | **Not implemented** |
| M7.5 | Public access flip (G3) | Owner decision after M7.1–M7.4 and the frame budget pass; the same change records the decision in ACCEPTANCE §3 | **Not implemented**; city remains `restricted` by design |

### M8 — Multiplayer synchronization hardening

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M8.1 | Protocol contract tests | One vocabulary in `shared/protocol.mjs`, implemented by Node and the Durable Object, with contract tests for both | **Partial**; movement, presence, doors, outfits and voice are tested in the Worker path |
| M8.2 | Floor and suite isolation | Two clients on different floors or suites never see or hear each other; covered by tests and a live two-client run | **Implemented, not verified** in a browser |
| M8.3 | Activity state sync | M5 activity state, spectators, reconnect and timeout are consistent across clients | **Not implemented** |
| M8.4 | Capacity and queue | A documented policy for the 64-player city limit (queue vs shard) — an owner product decision before it is built | **Open decision**, not a blocker for M1–M5 |
| M8.5 | Live two-client acceptance | Guest session create/revoke, presence, chat, suite doors, lift and an activity, against the deployed Worker, Neon and Durable Object | **Not implemented** |

**Fixed 8 Dec 2026 (found by the CI gate):** a restricted account joined the shared transport
instance with the default `location: 'world'`, so a join snapshot taken before its first refused
pose could show it standing inside the closed city. `joinHotelTransport` now joins such an account
as a lobby guest, and `server/test/world-access.test.mjs` asserts the join payload directly.

**Fixed 8 Dec 2026 (test-infrastructure flake):** test files run in parallel but several shared the
default `./data/loftlife.db`, which surfaced as `SQLITE_BUSY` ("database is locked") on a loaded
runner. Each `node:test` process now gets its own temporary data directory, the WAL pragma retries
on a busy database, and the realtime clock stops when the HTTP server closes so a tick cannot touch
a closed database during teardown.

### M9 — Character systems (protected)

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M9.1 | Studio and wardrobe usability on phone | Studio, wardrobe and the paid makeover flow fit 360 × 640 without trapping the player | **Partial** |
| M9.2 | Two main-cast NPCs on the forecourt | Placed, animated and non-intrusive; interiors remain NPC-free | **Verified** |
| M9.3 | Appearance sync across clients | Outfit and paid makeover broadcast, with a live two-client confirmation | **Implemented, not verified** in a browser |

### M10 — Mobile support and performance

| # | Item | Done when | Current truth |
| --- | --- | --- | --- |
| M10.1 | Chunk split | Entry route within the agreed gzip budget; Three and the catalog lazy-loaded | **Not implemented**; 3.05 MB + 1.57 MB raw entries |
| M10.2 | Texture and draw-call budgets | Recorded per scene, with a stated limit and a check that fails when exceeded | **Not implemented** |
| M10.3 | Adaptive tiers | Low/medium/high profiles chosen from measured capability, not user agent alone | **Partial**; graphics controls exist |
| M10.4 | Full touch pass | Every flow added in M4–M7 exercised at 360 × 640, 390 × 844, 820 × 1180, 1024 × 768 and landscape | **Not implemented** |
| M10.5 | Measured timings | Cold start, first frame and steady frame per profile, with the renderer named | **Not implemented** |

### M11 — Delivery and acceptance

Regenerate the Meridian delivery report from evidence; complete `ACCEPTANCE.md` with every row
classified and linked; screenshots and known limitations; `npm run verify` green; owner acceptance.

---

## 6. What is deliberately deferred

These are real gaps but not on the critical path, and none of them blocks a workstream:

- art-palette extraction and measured contrast AA (hygiene track, §7);
- the Unity 6 client spike (needs a separate product decision);
- TURN relay for voice (an operating-cost decision);
- load testing beyond the two-client run (after the capacity policy in M8.4);
- custom uploaded assets (validation, moderation and storage cost must exist first).

None of these is silently dropped. They are recorded here so nobody rediscovers them as "new" work.

---

## 7. Parallel hygiene tracks (do not block structural work)

These run inside whichever workstream touches the same file, and are otherwise picked up between
structural items:

| Track | Work | Rule |
| --- | --- | --- |
| Colour | Extract the 223 remaining art-palette hex values by domain per [COLOR-MIGRATION.md](COLOR-MIGRATION.md) | The `check:ui` baseline may only fall |
| Contrast | Measure AA on every sheet with a meter, not by eye | Record the tool and values in ACCEPTANCE |
| Devices | Physical Android and Windows shell, Safari and Firefox | Screenshots are evidence, not claims |
| Brand | Owner picks one of the two staged mark candidates (G4) | Nothing is wired before the choice |
| Docs | Keep ACCEPTANCE and this file current in the same change as the work | `check:docs` plus manual review |

---

## 8. The next twelve tasks, in order

Each is sized to land as one reviewable change with its own evidence. No approval is requested
between them unless a product decision is named.

1. **M1.1 + M1.2** — parcel-fit study script and the envelope invariant, with the chosen parcel
   exported from `shared/resort-architecture.mjs`. *Product input: none; G1 already constrains it.*
2. ~~**M1.3** — `check:meridian` gate wired into `verify`, initially asserting the truth it finds.~~
   **Structural half done 8 Dec 2026:** `scripts/check-meridian.mjs` is in `verify` and fails on a
   wrong level, plate, lift service, suite plan, door slot or lobby stand point. The parcel half
   lands with M1.2.
3. ~~**M2.3 + M2.4** — rear gallery link and restroom stand point; remove both `todo` markers.~~
   **Done 8 Dec 2026.** Both assertions already passed; the stale `todo` markers were removed and
   the tests now gate the build.
4. **M2.1** — `roomBuilder` consumes `roomPlanFor`; one suite number proves it end to end.
5. **M2.2** — the four suite types render distinctly.
6. **M1.4 + M1.5** — exterior massing derived from plates/cores/heights; arrival and signage review.
7. **M3.1 + M3.2** — lifts in B1 and L2; one B1 floor contract.
8. **M3.6 + M3.5** — scene registry as the single resolver; transition matrix recorded.
9. **M5.1 + M5.2** — activity framework and protocol events, with rule tests and no UI.
10. **M5.4** — arcade cabinet slice, solo, server-scored, mobile controls.
11. **M4 B1** — marketplace tenancy and three real storefronts on the existing Yuanzi/Tongbao ledger.
12. **M6 + M8.5** — first-session playthroughs and the live two-client acceptance session.

Then: M5.5 blackjack and M5.6 bowling, M4 lobby and casino content, M7 city life, M10 performance,
M11 delivery.

---

## 9. Definition of done (unchanged from RECOVERY-PLAN §8)

A **feature** works on keyboard/mouse and touch, has a clear prompt, feedback and exit, handles
permissions/disconnect/invalid state, is authoritative for shared state, has automated coverage for
its rules, and has a manual acceptance record where a device or second client is required.

A **destination** has geometry and an entrance that fit the world, players can enter and navigate
it, it has at least one real interaction or a deliberate social purpose, it performs on the target
tier, and its multiplayer and permission behaviour are verified.

A **release** is ready when no acceptance row is "Implemented, not verified" without a stated
reason and the owner has signed the delivery report.

---

## 10. How this file is kept honest

- A status changes only in the change that produces the evidence, and the evidence is named.
- A defect that is found but not fixed is written here as a defect, never softened into "future
  polish".
- `npm run verify` is the release gate. It is never made green by weakening a check.
- If a workstream's exit cannot be met, the workstream stays open and the reason is written down;
  the sequence moves to the next unblocked item rather than pretending the exit was met.
