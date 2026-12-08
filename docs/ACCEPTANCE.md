# LoftLife acceptance matrix

**Purpose:** one honest, living record of every commission requirement and its current state.
This file is updated in the same change that moves a requirement, never afterwards.

**Status vocabulary**

| Status | Meaning |
| --- | --- |
| **Verified** | Exercised in a running client (and with two clients or a device where relevant), with evidence linked. |
| **Implemented, not verified** | Code and tests exist, but the player-facing behaviour has not been exercised. |
| **Partial** | Some of the requirement is real; named gaps remain. |
| **Not implemented** | No working implementation. |

**Baseline:** 7 December 2026, branch `feat/meridian-exterior`, before the recovery phases.
`npm run check:hotel` failed 4 of 11 checks at this baseline; it is now derived from the layout
module and passes. Nothing below is marked Verified on compile success alone.

---

## 1. Commission requirements

| # | Requirement | Status | Evidence and gap | Phase |
| --- | --- | --- | --- | --- |
| 1 | Audit the existing project before changing geometry | Verified | [AUDIT-2026-12-07.md](AUDIT-2026-12-07.md), [AUDIT.md](AUDIT.md) | done |
| 2 | Real, cited architectural research | Verified | [MERIDIAN-RESEARCH.md](MERIDIAN-RESEARCH.md) | done |
| 3 | Dimensioned master plan and capacity report | Partial | Plan is real and validated (`shared/resort-architecture.mjs`), but the 212 × 144 m envelope contradicts the 112.2 × 23.4 m city precinct | 3 (G1) |
| 4 | ONE enormous connected building, not a campus | Partial | Interiors are one building; the city reads as three small wings on three blocks | 3 (G1) |
| 5 | Not square, not small, not a basic rectangular tower | Partial | Plan is asymmetric and large; the city massing does not express it | 3 |
| 6 | Ten levels including B1 | Partial | Plan verified by tests; B1 map travel and B1 presence are broken | 4 |
| 7 | B1 marketplace | Partial | 50 spaces built; most shops are hint-only, no tenancy or purchase flow | 3, 6 |
| 8 | L1 lobby as a destination, never the spawn | Partial | Spawn rules verified; the lobby has little to do | 5 |
| 9 | L2 casino and entertainment | Implemented, not verified | Geometry and anchors exist; no playable game | 6 (G2) |
| 10 | L3–L8 residences | Partial | 281 suites allocated; the four galleries are joined by walkable corridor and both circulation regressions now run as real gates. The suite scene still builds one shell instead of `roomPlanFor` | 3 |
| 11 | L9 rooftop resort | Implemented, not verified | Built and plan-tested; never opened in a browser | 3 |
| 12 | Working circulation (lifts, stairs, escalators) | Partial | Doors/stairs work; lifts missing in B1/L2; escalators are doors | 4 |
| 13 | Meaningful interactions | Partial | Doors, seats, beds, lifts, transit are real; flagship venues are hints | 6 |
| 14 | Characters preserved; no NPCs inside | Verified | Interiors spawn none; resident rig hidden; two main-cast NPCs stand on the forecourt | — |
| 15 | Ownership, allocation and spawn inside the assigned room | Verified | `src/App.tsx:1846-1866`; layout and allocation tests | — |
| 16 | Multiplayer identity and presence | Implemented, not verified | Server suites pass; no two-client browser test | 4, 6 |
| 17 | Updated maps and directory | Partial | Building map is canonical; city map marks a point, not the three wings; B1 floor bugs | 4 |
| 18 | Visual quality and performance | Partial | Exterior is plain; measurements are software-only | 3, 8 |
| 19 | Tests and honest verification | Partial | Suite green; Phase 2A browser suite passed on six viewports; no physical-device or two-client evidence yet | 1 |
| 20 | Delivery report with per-requirement classification | Partial | Report exists but overstates completion; README contradicted it | 1, 9 |

---

## 2. Phase exit records

Each phase appends one block when it is finished. A block is not written until the evidence exists.

### Phase 1 — Single truth and green gates

| Check | Result | Evidence |
| --- | --- | --- |
| Hotel gate derives from the layout module | pass | `scripts/check-hotel-airport.mjs` |
| All gates run from one command | pass | `npm run verify` |
| Current documents agree with the architecture | pass | `npm run check:docs` |
| Superseded documents are marked | pass | historical banners in the four old reports |
| Baseline numbers recorded | pass | this file, §1 |
| Owner decisions recorded | pass | this file §3; [RECOVERY-PLAN.md](RECOVERY-PLAN.md) §1 |

### Phase 2 — Design foundation

**Status: 2A/2B/2C/2D implemented. Phase 2 is not passed: the remaining art-palette values,
measured contrast, and physical-device/two-client evidence are still open. Phase 3 has not
started.**

| Check | Result | Evidence |
| --- | --- | --- |
| Semantic tokens, 12 px type floor, 100–600 z layers, one scrim | pass | `src/index.css`; 0 tiny or off-scale type in `src`; 0 arbitrary `z-[…]` |
| One `Dialog` plus `Button`, `IconButton`, `Field`, `Toggle`, `Segmented` | pass | `src/hud/primitives.tsx`; 44 px controls, focus trap, Escape, scroll lock, safe areas |
| Lift, door actions, keycard and doorbell migrated without losing behaviour | pass | the four components; interaction suite below |
| One live building name | pass | old name is zero in `src`, `shared`, `server`; `check:docs` green |
| `check:ui` in the release gate | pass | tiny 0, off-scale 0, arbitrary z 0, old name 0; 223 legacy hex ratcheted, down from 305; plan in [COLOR-MIGRATION.md](COLOR-MIGRATION.md) |
| Real-screen browser suite at six viewports | pass | 1440×900, 1366×768, 1024×768, 390×844, 844×390, 320×568; lift travel, door unlock, keycard and doorbell at all six; landing and auth at desktop + phone; no console errors; [screenshots](review/phase2) |
| Original mark | **review pending** | [candidates and sheet](brand/logo-review.html); current mark unchanged, nothing wired |
| Remaining modal overlays on the one dialog | pass | travel, taxi, airport, city/building maps, directory, shop, wallet, inventory, bank, character, room settings, sync conflict, worlds, player card, admin and world studio; `TravelTransition` is a system state |
| One menu instead of `GameMenu` + `WorldMenu` | pass | `WorldMenu.tsx` deleted; Manage and Controls extracted into `GameMenu`; `M`/back toggle one menu |
| Actual-game design pass | pass | menu, controls, character studio, inventory, shop, wallet, building map/directory, worlds and City Studio exercised in the running suite/city at desktop, phone and landscape |
| Contrast AA audit of every sheet | **not done** | visual inspection only; no colour-meter measurement |
| Physical Android/Windows, Safari/Firefox, two-client | **not done** | headless Chromium on a software renderer only |

**Why the phase is not passed:** its own exit criterion still requires no raw hex, measured AA
contrast and the full device matrix. The one-menu collapse, modal migration, 44 px targets and
six-viewport containment now pass; the remaining 223 values are documented art palettes, not
unreviewed UI chrome, but the exit is not claimed until they are extracted and the other evidence
exists.

### Phase 3 — Meridian structure

Not complete. G1 is approved, so the footprint decision is not a blocker.

| Check | Result | Evidence |
| --- | --- | --- |
| Structural half of `check:meridian` in the release gate | pass (8 Dec 2026) | `scripts/check-meridian.mjs`: 10 levels, plates inside the 212 × 144 m envelope, a lift bank on every level, 281 planned suites, 47 door slots per residential floor, 7 lobby stand points; fails when any of those facts is wrong |
| Envelope equals the executed city parcel (M1.2) | **not done** | G1 is decided but the parcel does not exist yet; the gate cannot assert it |
| Every space reachable, every entry walkable | **not done** | needs the built-scene walkability harness |

### Phase 4 — Circulation and wayfinding

Not started.

### Phase 5 — First session and lobby

Not started.

### Phase 6 — Activities

Not started; blocked on decision gate G2 (stakes).

### Phase 7 — City life

Not started; blocked on decision gate G3 (city access).

### Phase 8 — Mobile and performance

Not started.

### Phase 9 — Delivery

Not started.

---

## 3. Decision gates (approved 7 December 2026)

| Gate | Decision | Binding constraints | Recorded |
| --- | --- | --- | --- |
| G1 | **Option A** — preserve the 212 × 144 m building and its plans; re-site it to a fitting parcel | The parcel must be near the airport, must not take airport land, and must not shrink the building or the interior programme | 7 Dec 2026 |
| G2 | **Option A** — free, non-purchasable, non-convertible chips | Playable multiplayer games with scoring, leaderboards and synchronized sessions | 7 Dec 2026 |
| G3 | **Option A** — open the city after Phase 7 verification | Staff/beta access during recovery; public access only after functionality, multiplayer and performance pass | 7 Dec 2026 |
| G4 | **Option B** — original LoftLife mark | Do not use the Friendr mark unless ownership is confirmed in writing; the new mark follows the LL pink/lavender/blue direction and is owner-reviewed. Two candidates are ready; the owner's choice is pending and the current mark is unchanged | 7 Dec 2026 |

---

## 4. How to update this file

1. Change the requirement row and link the evidence in the same commit as the work.
2. Never move a row to Verified from a build, a unit test or a screenshot alone.
3. A row blocked by a decision stays Partial and names the gate.
4. At delivery, every row must be Verified or carry a stated limitation.
