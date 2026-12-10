# Meridian residential floors 3–9 — delivery report

**Assignment:** Development Assignment 4 — floors 3–9
**Date:** 9 December 2026
**Status:** Implemented, checked and committed locally. Not deployed or merged.

## 1. Canonical building model

The merged plan makes L3–L9 residential and keeps the Roof as a separate level.
The canonical stack is therefore **11 levels**:

| Index | Level | Use |
| --- | --- | --- |
| 0 | B1 | Marketplace |
| 1 | L1 | Grand Lobby |
| 2 | L2 | Casino & Entertainment |
| 3–9 | L3–L9 | Seven residential floors |
| 10 | Roof | Pool, cabanas, sky lounge, dining, event deck, garden |

`LEVEL_COUNT = 11`, `LEVEL_ROOFTOP = 10`, `HOTEL_FLOORS = [3,4,5,6,7,8,9]`.
The old ten-level assumption (L9 = rooftop) is superseded. The rooftop programme
moved to level 10 and keeps its existing spaces and shell names as `meridian.l10.*`.

## 2. Floor architecture

All seven floors use one **124 × 124 m** square plate at `(-62, -62)`:

- Central 32 × 32 m core with **Residential Lift Bank A** (4 cars, B1–Roof) and
  **Residential Lift Bank B** (4 cars, L2–L9).
- Continuous rectangular public loop: 96 × 96 m outer edge, 88 × 88 m inner hole,
  4 m corridors on all four sides, plus four suite/service links.
- Suites surround the loop and the core. Standard floors hold **47 suites**
  (28 outer, 19 inner); L7 holds **46**; L9 holds **24 Sky Penthouses**.
- Each floor has a residents' lounge and chill area, west and east housekeeping /
  building-service rooms, ice and vending, and two corner terraces.

| Level | Suites | Amenity | Number range |
| --- | --- | --- | --- |
| L3 | 47 | Winter Garden | 301–347 |
| L4 | 47 | Reading Library | 401–447 |
| L5 | 47 | Residents Fitness | 501–547 |
| L6 | 47 | Sky Terrace | 601–647 |
| L7 | 46 | Residents Kitchen | 701–747 (711 = housekeeping) |
| L8 | 47 | Club Lounge | 801–847 |
| L9 | 24 | Sky Lounge | 901–924 |

**Level 9 designation:** the approved master plan calls it
**Sky Residences · Penthouses 901–924 & Sky Lounge**. It is a 24-key perimeter
collection with six suites per side and a 14 × 14 m corner terrace at each corner.
It is not a copy of Level 8: no Club Lounge, no 47-key ring, different suite type
(`sky-penthouse`) and a separate shell set.

## 3. Suite inventory and numbering

- **281 approved suites preserved** exactly: 301–347, 401–447, 501–547,
  601–647, 701–747 (without 711), 801–847. Existing numbers 301–311 … 801–811
  keep their numbers, floor and 14 × 14 m plan.
- **24 new suites**: 901–924 on L9.
- **Total: 305 suites.** No duplicate suite number exists.
- Every suite is **14.0 × 14.0 m** (196 m²) with entry, living, kitchen, bathroom,
  bedroom and wardrobe zones.
- Suite doors are keyed by room number (`suite-entry:<number>`), not by array slot.
  Every suite exits back to `meridian.l<floor>.residential-loop-<floor>`.

The old 47-slot numbering rule no longer describes the floor plan, but no old
number was removed or renumbered. The new loop uses positions, not slot indices.

## 4. Multiplayer shells and persistence

`shared/meridian-shells.mjs` now registers **517 shells**:

| Level | Shells |
| --- | --- |
| B1 | 50 |
| L1 | 53 |
| L2 | 29 |
| L3–L8 | 55 each |
| L9 | 34 |
| Roof | 21 |

- Each suite is an independent private shell with owner-only access.
- Its exit is the floor's public loop; entering through the door resolves from the
  loop to the correct suite shell.
- Staff may enter service rooms; residents and guests may not.
- Room design overrides are stored per shell through the existing design studio
  (`publishShellDesign` / `getShellDesign`); a saved redesign survives reload and
  never changes a neighbour.
- `validateShellRegistry()` and `validateArchitecture()` both return `[]`.

## 5. Screenshots

One full architectural sheet per floor, rendered from the canonical plan data:

| Floor | Screenshot |
| --- | --- |
| L3 Winter Garden | [residential-floor-3.png](screenshots/residential-floor-3.png) |
| L4 Reading Library | [residential-floor-4.png](screenshots/residential-floor-4.png) |
| L5 Residents Fitness | [residential-floor-5.png](screenshots/residential-floor-5.png) |
| L6 Sky Terrace | [residential-floor-6.png](screenshots/residential-floor-6.png) |
| L7 Residents Kitchen | [residential-floor-7.png](screenshots/residential-floor-7.png) |
| L8 Club Lounge | [residential-floor-8.png](screenshots/residential-floor-8.png) |
| L9 Sky Residences | [residential-floor-9.png](screenshots/residential-floor-9.png) |

These are plan-sheet captures, not in-engine 3D captures. A dev-only
`?dev=capture-floor&floor=N` hook and `scripts/capture-residential-floors.mjs`
were added for future 3D stills, but the 3D overview camera did not produce a
usable frame in this session.

## 6. Tests and checks

Passing on this branch:

| Check | Result |
| --- | --- |
| `server/test/residential-floors.test.mjs` (new) | 8/8 |
| `server/test/meridian-shells.test.mjs` | 17/17 |
| `server/test/hotel-architecture.test.mjs` | 16/16 |
| `server/test/hotel-layout.test.mjs` | 5/5 |
| `server/test/meridian-multiplayer.test.mjs` | 11/11 |
| `server/test/building-map.test.mjs` | 18/18 |
| `server/test/stairs.test.mjs` | 6/6 |
| `server/test/meridian-design-studio.test.mjs` | pass |
| `npx tsc --noEmit` | pass |
| `npm run build` | pass |
| `npm run check:meridian` | pass |
| `npm run check:meridian-shells` | pass |
| `npm run check:hotel` | pass |
| `npm run check:docs` | pass |
| `npm run check:interiors` | pass |

The new floor test covers the seven 124 × 124 m plates, loop continuity, both lift
banks, the 281 + 24 inventory, 14 × 14 m rooms, per-floor amenities, door-to-shell
resolution, owner/staff access, routes from every suite to its lift, and a saved
suite redesign that persists without touching its neighbour.

The multiplayer test runs a real gateway and covers presence isolation, capacity,
refusal of private and staff-only rooms, and arrival/loop/suite transitions.

## 7. Files changed

Core plan and data:

- `shared/meridian-residential.mjs` (new)
- `shared/resort-architecture.mjs`
- `shared/hotel-layout.mjs`
- `shared/meridian-shells.mjs`
- `shared/meridian-room-design.mjs`
- `shared/building-map.mjs`

3D and client:

- `src/game/resort/resortBuilding.ts`
- `src/components/RoomViewport.tsx`
- `src/App.tsx`

Drawings and tools:

- `scripts/render-architecture-plans.mjs`
- `scripts/check-meridian.mjs`
- `scripts/check-hotel-airport.mjs`
- `scripts/check-docs.mjs`
- `scripts/capture-residential-floors.mjs` (new)
- `docs/architecture/A-00 … A-11`, `docs/architecture/rooms/*`
- `docs/meridian-shells.json`

Tests:

- `server/test/residential-floors.test.mjs` (new)
- `server/test/hotel-architecture.test.mjs`
- `server/test/hotel-layout.test.mjs`
- `server/test/meridian-shells.test.mjs`
- `server/test/meridian-multiplayer.test.mjs`
- `server/test/building-map.test.mjs`

Docs:

- `docs/MERIDIAN-BUILDING.md`
- `docs/MAPS-NAVIGATION.md`
- `README.md`
- `plan.md`
- this report

## 8. Commit reference

`85000887c9dddc16388fc8a72a1d43ff12b87a50`

The commit is local only. No push, merge or deployment was done.
