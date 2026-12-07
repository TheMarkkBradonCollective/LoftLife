# Meridian delivery report

> **Historical increment (7 December 2026).** This report covers the exterior-rebuild branch only.
> Current per-requirement status is in [ACCEPTANCE.md](ACCEPTANCE.md); the recovery sequence is in
> [RECOVERY-PLAN.md](RECOVERY-PLAN.md). It is not a statement that the building is finished.

Commission: complete Meridian architectural rebuild, implementation and verification.
This report covers the **exterior rebuild** delivered in this branch, plus the state
of the interior rebuild that already landed on `main` in `edc1c5a`. Every claim is
classified as **Verified**, **Implemented, not verified**, **Partial**, or
**Not implemented**, with the command or artefact that supports it.

Date: 2026-12-07. Branch: `feat/meridian-exterior`.

---

## 1. Repository audit

- Active branch at the start: `freebuff/8cb483e416475589b82516a0`, HEAD `edc1c5a`
  ("Rebuild the Meridian as one ten-level resort…"), identical to `origin/main`.
- The ten-level interior (`shared/resort-architecture.mjs`, 281 suites, B1–L9
  scenes, circulation, maps, drawings) was already merged. `validateArchitecture()`
  and `validateBuildingMap()` return `[]`; 542 server tests pass.
- **What did not exist:** a city exterior matching that plan. `worldBuilder.ts`
  still built a 11.6 m wide, 20.5 m tall box with a 4.6 m deep upper block and a
  "7 FLOORS · 65 SUITES" plaque, on a 33.8 × 26.5 m plot. That is the "one square
  building" in the commission. Interiors were unreachable at any believable scale
  from it.
- Reused rather than rebuilt: the arrival portal and its props
  (`cityHotelEntrance.ts`, `cityHotelProps.ts`), the door group and interaction
  wiring, the city material/facade helpers, the city capture harness, and the
  entire interior plan data.
- **Discovered defects:** the old entrance sat 7.6 m inside its block, so no tower
  could occupy the plot; capture camera offsets in the city QA path were being
  ignored; canvas signage depends on webfonts that headless Chrome does not have.

## 2. Architectural research

Carried over from `docs/MERIDIAN-RESEARCH.md` (real sources, cited there): Marina Bay
Sands (Safdie), Jewel Changi (Safdie), City of Dreams (Zaha Hadid), Burj Khalifa
(SOM), Via 57 West (BIG), American Copper Buildings (SHoP), De Rotterdam (OMA).
This branch adds no new research claims.

## 3. Selected concept and rationale

Three connected wings on three city blocks, joined over the retained streets by two
glazed galleries. Rationale:

- The plan's parti is already west / central / east galleries plus a rear wing; the
  block layout can express that without demolishing the street grid or rerouting
  traffic (the alternative — a 212 m superblock — would have severed two streets and
  the traffic network).
- Bridges make "one building" literal while keeping streets open beneath them.
- Each wing is real, not decorative: west = Fashion wing, central = arrival/atrium,
  east = Dining wing, matching the interior destinations behind each portal.
- Different roofs (40.2 / 43.8 / 36.6 m), a west setback and an east cantilever give
  three silhouettes from the plaza.

## 4. Dimensioned exterior

| Item | Value | Source |
| --- | --- | --- |
| Precinct span across wings | 112.2 m | `CITY_LAYOUT.hotelWings` (u 402.9–515.1) |
| Wing width / depth | 29.3–31.2 / 23.4 m | same |
| Heights (west / central / east) | 40.2 / 43.8 / 36.6 m | same |
| Podium | 0–9.6 m double-height glazing | `MERIDIAN_LEVEL_HEIGHTS` |
| Entertainment band | 9.6–16.8 m | same |
| Residential floors | 6 × 3.6 m, 16.8–38.4 m | same |
| Rooftop | 38.4–43.8 m, lantern to 47.6 m | same |
| Bridges | L2 (9.6–16.8) and L9 (38.4–41.0) | `meridianExterior.ts` |
| Arrival portal | 19 m wide, 10.55 m lintel, 32 m canopy | same |
| World units | 1 unit = 1 m, street space `x = u + 0.42z` | `cityLayout.ts` |

## 5. Exterior implementation

`src/game/meridianExterior.ts` (new, ~700 lines) builds sheared prisms in street
space so every wall follows the diagonal grid, with merged geometry per material.
`worldBuilder.ts` now calls it, hides the old box, rotates the arrival portal to face
the plaza, and registers its obstacles and camera occluders.

**Verified:** renders in the city scene (`?dev=capture-city&shot=hotel`, screenshots
below) and in isolation; no missing geometry observed in the rendered views.
**Not verified:** shadows, night lighting and mobile draw-call budget in the real
composite scene.

## 6. B1–L9 floor plans

Unchanged from `edc1c5a` (`shared/resort-architecture.mjs`, drawings A-00…A-09,
281 suite sheets). Not re-verified visually in a browser in this session.

## 7. Residential capacity

281 suites: 47 slots on each of L3–L8, minus the L7 housekeeping slot. Preserved
numbers 301–311 … 801–811; additive numbering to 347/447/…/847; 24 guest rooms.
Reported by `hotel-layout.test.mjs` and `validateArchitecture()`, both passing.

## 8. Circulation

Six lift banks, four stairs, two B1↔L1 escalators, as documented in
`docs/MERIDIAN-BUILDING.md`; the city exterior adds two street bridges at L2/L9.
Elevator/stairs behaviour is covered by the passing server suites, not by a browser
walk-through.

## 9. Interaction inventory

Carried over: click-to-interact doors, furniture, shops, lifts, game tables, pool,
rooftop. No interaction code changed in this branch except the arrival portal
orientation, which reuses the same door group and `loftDoorEntryPos` contract.

## 10. Ownership and spawning

Unchanged and still enforced server-side: login resolves the suite or guest room
before the scene loads, and the lobby is never the spawn. The city entrance change
only flipped the outdoor arrival point from `door.z + 2.2` to `door.z − 2.2` and
updated `lerp`-free obstacle/prop coordinates to match.

## 11. Multiplayer

No multiplayer code was changed. **Not verified:** no two-client browser test was
run in this session. The existing server suites (542 tests) pass.

## 12. Maps and wayfinding

The city map uses `CITY_LAYOUT.hotelCenter`, which still resolves inside the new
precinct; the interior maps and directory are unchanged. **Partial:** the city map
marker is not redrawn as a three-wing footprint.

## 13. Performance measurements

Measured on the isolated exterior harness (SwiftShader, 1400×900, one frame):

| Metric | Value |
| --- | --- |
| Exterior meshes | 109 |
| Draw calls (exterior only) | 116 |
| Triangles (exterior only) | 3,252 |
| Geometries / textures | 115 / 6 |
| First frame, software rasteriser | 111.6 ms |

Geometry is cheap; the draw-call count is high for the triangle count because each
material band is its own merged mesh. **Not verified:** composite-scene frame time,
mobile GPU cost, or a hardware-accelerated measurement.

## 14. Test commands and results

```
node --test server/test/*.test.mjs      # 542 tests, 540 pass, 0 fail, 2 todo
npx tsc --noEmit                        # exit 0
npm run build                           # exit 0
validateArchitecture()                  # []
validateBuildingMap()                   # []
```

Regressions fixed during this work: none surfaced by the suite after the exterior
change.

## 15. Browser and device testing

- Headless Chromium (swiftshader) at 1400×900, desktop layout, in-game city scene and
  the isolated exterior harness. Screenshots: `.tmp/shots/ext-final.png`,
  `ext-hero3.png`, `ext-plaza.png`, `ext-aerial.png`, `hotel-b.png`…`hotel-g.png`.
- **Not tested:** portrait mobile, touch controls, a real device, Safari/Firefox.
- **Limitation:** the city capture camera offsets are ignored by the running scene,
  so in-game screenshots are framed by the fallback arrival camera; the isolated
  harness was used to judge the massing. Canvas signage text does not render in
  headless Chrome (no system fonts); it should render in a normal browser via the
  bundled Fraunces/Plus Jakarta webfonts, but that was **not** visually confirmed.

## 16. Known limitations

1. **Scale mismatch (material):** interiors are planned on 212 × 144 m; the city
   precinct is 112.2 × 23.4 m. The parti and programme match, the dimensions do not.
2. The exterior reads as a competent but plain modern composition, not yet the
   "premium resort" of the brief: materials are flat colours, detailing and entourage
   are sparse, and the arrival portal needs an interior-lit soffit and clearer
   signage.
3. The sign texture is unverified in a real browser.
4. Interior floors, rooftop and B1 were not opened in a browser this session.
5. City map marker is still a point, not a footprint.
6. No two-client multiplayer test.

## 17. Migration and compatibility

- Suite numbers, ownership, guest allocation, persistence and the door domain are
  untouched.
- `loftDoorPos` moved to the block's north edge and now faces north; the arrival
  point, threshold, ATM, props and camera were updated with it.
- Two blocks changed kind to `loft_hotel_wing`; ordinary buildings no longer spawn
  there. Streets, traffic and sidewalks are unchanged and remain open under the
  bridges.
- No database, migration or API change.

## 18. Files and systems changed

- New: `src/game/meridianExterior.ts`, `exterior-preview.html`,
  `src/dev/exteriorPreview.ts` (QA harness), this report.
- Changed: `src/game/cityLayout.ts` (wing blocks, `hotelWings`, north-facing door),
  `src/game/worldBuilder.ts` (old box removed, exterior wired, portal rotated),
  `src/components/RoomViewport.tsx` (arrival door plane, capture camera handling),
  `src/game/cityCaptureSpawns.ts` (hotel shot framing), `docs/MERIDIAN-BUILDING.md`.

## 19. PR and commits

Branch `feat/meridian-exterior`, commit(s) listed in the PR. The previous interior
rebuild is `edc1c5a` on `main`.

---

## Acceptance gate, item by item

| Requirement | Status |
| --- | --- |
| One enormous, connected, multi-wing building | **Verified** in render: three wings joined by two galleries |
| Distinctive, visibly massive exterior | **Partial**: 112 m wide, 40–44 m tall, three silhouettes; still plain in material and detail |
| Interior matches exterior | **Partial**: parti, storey stack and programme match; dimensions do not (212 m plan vs 112 m precinct) |
| All ten levels implemented | **Implemented, not verified** this session |
| Substantial, functional B1 marketplace | **Implemented, not verified** this session |
| Large multi-storey atrium lobby | **Implemented, not verified** this session |
| Casino/entertainment with real gameplay | **Implemented, not verified** this session |
| Six residential floors, real suites | **Implemented, not verified** this session |
| Expanded capacity | **Verified** by tests: 281 suites (was 65) |
| Rooftop resort | **Implemented, not verified** in game; visible from the exterior aerial view |
| Working lifts/stairs/escalators | **Implemented, not verified** in a browser |
| Interactions click-to-use | **Implemented, not verified** in a browser |
| Character system preserved | **Implemented, not verified** |
| Spawn inside assigned room | **Implemented, not verified** in a live session |
| Multiplayer integration | **Not verified** (no two-client test) |
| Maps match the building | **Partial** (interior maps yes; city footprint no) |
| Premium visual quality | **Partial** |
| Performance measured | **Verified** for the exterior in isolation only |
| Desktop and mobile | **Not verified** (desktop headless only) |
