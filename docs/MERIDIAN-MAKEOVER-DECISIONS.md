# Meridian makeover — decision report

**Date:** 10 December 2026
**Follow-up to:** PR #144 (`feat/meridian-building-makeover`)
**Plan of record:** [plan.md](../plan.md) §11

This report gives the real geometry and the available choices for the five
conflicts found in the makeover audit.

**Decisions (approved 10 December 2026, all recommended options):** the exterior
is rebuilt to 124 × 124 on the existing parcel; eight lift cab shells are added
(495 shells / 9,695 capacity); L9 stays and the plan text is corrected; the Roof
keeps one public room plus four service rooms; door-based entry and same-door
return are implemented. The sections below record the options that were
approved.

---

## 1. Building footprint

### What the plan says

- plan.md §11.0: Lower Level, L3–L9 and Roof are **124.0 m × 124.0 m square**.
- L1 and L2 are plus / cross-shaped inside the same 124 × 124 bounding box.
- The plan's own plates confirm this: every square level is `{x: -62, z: -62,
  w: 124, d: 124}`.

### What the city has

- The approved G1 parcel is **212 m × 144 m** (`BUILDING_BOUNDS`), on the
  `precinct-S-Z-26-30` superblock. Its kerb box is about 286.7 m × 148.0 m in
  street space.
- **The 124 × 124 plan fits inside the existing parcel** with about 44 m spare
  east–west and 20 m spare north–south. No street, block or parcel change is
  needed.

### What the exterior is now

- The exterior is **about 112.2 m wide × 23.4 m deep**, built from the
  residential gallery strips and three wings, not from the 124 × 124 plates.
- This is why the building reads as a low three-wing block instead of the
  planned square high-rise.

### Correction to the earlier audit

The first audit said the city parcel was 112.2 × 23.4 m. That was wrong: those
are the exterior's current dimensions. The parcel is 212 × 144 m and is large
enough for the plan. The conflict is between the **plan and the exterior
massing**, not between the plan and the city.

### Options

| Option | What happens | Impact | Recommendation |
| --- | --- | --- | --- |
| **A. Rebuild the exterior to 124 × 124** | Use the plan's square plates for LL, L3–L9 and R; keep the plus podium at L1/L2; keep the existing parcel | Exterior geometry only. Interiors, shells, capacities and city streets unchanged | **Recommended** |
| B. Keep the three-wing massing | Change plan §11 to a 112.2 × 23.4 m three-wing building | Contradicts the approved plan and the 124 × 124 plates; interiors would not match the exterior | Not recommended |
| C. Hybrid | 124 × 124 podium with stepped upper wings | Larger change; needs a new massing study | Possible later |

---

## 2. Elevator shells

### What the plan says

- §11.4: each cab is a **shared room**, one instance per car, maximum 10 people.
- 4 cars per bank, 8 cars total.
- §11.0: registry totals are **487 shells, 9,615 capacity**.

### What the registry has

- 487 shells, 9,615 capacity.
- **No cab shells.** The lift module (`scripts/elevators/`) is built and has 34
  passing tests, but it is not in the registry, the gateway or the renderer.

### What must change

| Option | Registry | Capacity | Notes |
| --- | --- | --- | --- |
| **A. Add 8 cab shells** | 487 → **495** | 9,615 → **9,695** (+80) | One shell per car, capacity 10, `role: 'elevator'`, `level: null`, exits on every served floor. Update plan §11.0 totals and the gate. **Recommended** |
| B. Separate lift registry | 487 unchanged | 9,615 unchanged | Breaks the "one registry" rule in §11.1 |
| C. Cabs without capacity | 495 | 9,615 | Contradicts the 10-person cap |

### Also required for either option

- Server authority: one elevator system per instance, ticked in the loop.
- Broadcast cab state (passengers, floor, direction, doors, requests) to the cab
  shell only.
- Client: walk-in cab geometry, inside floor panel, outside Up/Down panel.
- Capacity refusal, slot release on exit and disconnect.

---

## 3. L9

### The exact conflict

| Source | Statement |
| --- | --- |
| plan.md line 5 (9 Dec note) | "The built stack is the **ten-level** Meridian: Lower Level, L1, L2, L3–L8 and the Roof (R). **L9 is not built** and the Roof is the top level." |
| plan.md line 122 | "one unified ten-level stack, **LL → 1 → 2 → 3–9 → R** … L3–L9 residences" |
| plan.md line 333 (§11.0) | "**LL → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9**, then Roof" |
| plan.md line 341 | "on each of **L3–L9** the elevators sit in the centre" |
| Code | L9 is built: 34 shells, 24 penthouses 901–924, then Roof (R) |

### Options

| Option | What happens | Impact | Recommendation |
| --- | --- | --- | --- |
| **A. Keep L9 and fix line 5** | L9 stays as the Sky Residences floor; line 5 is corrected to eleven levels | No code change; plan wording only | **Recommended** |
| B. Remove L9 | Roof becomes the top level; 24 penthouses and 34 shells are removed | Large data, suite-number and shell change | Not recommended |

---

## 4. Roof

### What the plan says

- §11.0: "one shared Roof room shell containing the pool, large lounge and bar
  back-to-back with Bank A. Keep these together as one room."
- Capacity for that room: **140**.

### What the registry has

| Shell | Capacity | Access |
| --- | ---: | --- |
| Roof · Pool, Bar & Lounge | 140 | public |
| Changing Rooms | 44 | public |
| Rooftop Restrooms | 10 | staff |
| Roof Plant & Maintenance | 10 | staff |
| Rooftop Service Store | 10 | staff |
| **Total** | **214** | |

### Options

| Option | What happens | Impact | Recommendation |
| --- | --- | --- | --- |
| **A. Keep one public room plus service rooms** | Pool, bar and lounge stay one shell; the four service rooms stay separate behind walls | No code change; plan wording clarified | **Recommended** |
| B. Merge all five into one shell | Service rooms lose privacy and access control | 4 shells and 74 capacity removed | Not recommended |

---

## 5. Door entry

### What the plan says

- §11.2: a door tap is a real network transition. Entry spawns just inside that
  door; exit spawns just outside the same door. Rooms with several doors
  remember which door was used. Refusals keep the player in the previous shell.

### What the code does now

- The client resolves the shell from the live pose every 100 ms
  (`src/App.tsx`).
- No `{ fromShell, doorId }` is stored on the connection.
- Every scene has a fixed spawn point, so same-door return does not exist.

### What must change

1. **Protocol:** add `entryDoor` and `fromShell` to the transition message and
   the presence record.
2. **Server:** `applyShell()` stores the entry door per connection; the exit
   target uses it; disconnect clears it.
3. **Client:** a door tap starts the transition; the spawn is computed from the
   door's inside/outside points; pose-derived shell assignment becomes a
   fallback only.
4. **Tests:** two-way transitions, multi-door memory, refusal, disconnect.

| Option | What happens | Impact | Recommendation |
| --- | --- | --- | --- |
| **A. Full door-based entry** | Plan-compliant entry, exit and same-door return | Server, Worker, client, shared doors, tests | **Recommended** |
| B. Keep pose-derived entry | No protocol change | Does not meet §11.2 | Not recommended |

---

## 6. What happens after your decision

- Footprint: rebuild the exterior massing to the chosen shape.
- Elevators: add the cab shells and wire the shared cab system.
- L9: keep or remove the floor, then update the plan text.
- Roof: keep the service rooms or merge them.
- Doors: implement door-based entry and same-door return.

The floor interiors (LL, L1, L2, L3–L9, Roof) can be dressed without changing
these decisions, but the five items above change structure, capacity or
circulation, so they wait for your answer.
