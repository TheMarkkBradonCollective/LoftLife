# Floor 1 visual QA — 9 December 2026

Status: **not approved for merge.** The floor renders and most of the
follow-up fixes are visible, but two required runtime checks are still open
and one plan conflict needs a decision.

All images below are real frames of the running game, rendered by the dev
still-camera probe (`?dev=capture-interior`). They are not concepts or plans.

## Follow-up corrections

### 1. Wing entrances — fixed

- Removed all four 5.4 × 4.2 m door leaves and their frames from the atrium.
  They were `placePlanDoor` rigs at `lobby:fashion` and the other three mouths.
- The mouths are now the open 11.6 m bronze portals built by
  `meridianAtrium.ts`. No leaf, no door rig, no collision.
- Added a bronze threshold inlay at each mouth.
- Fixed the portal titles: the north mouth said Fashion and the south said
  Lifestyle. They now read Entertainment and Lifestyle.
- The door tests now assert 25 lobby rigs (restroom plus 24 destinations) and
  that no wing mouth has a rig.

Evidence: `floor1-qa-entrance-{fashion,dining,ent,life}-atrium.png` and
`-wing.png` (both directions for every wing).

### 2. Reception — fixed

- The 14.4 m brown mass was the generic lounge wall: the plan files reception
  as an amenity, so `themeFor()` did not route it to the front-desk fit-out.
- Reception and the service desks now map to `frontdesk` whatever their kind.
- New feature wall: fluted walnut, bronze trim, cove light, two sconces and a
  lit `MERIDIAN / Front Desk · Check-in · Concierge` wordmark. The existing
  desk, terminal, bell and guest-service anchor are unchanged.

Evidence: `floor1-qa-reception.png`, `floor1-qa-mobile-reception.png`.

### 3. Restroom frontage — renders

- The sign `ATRIUM RESTROOMS` and the bronze portal render from the atrium.
- The leaf still shows closed in the still after `openDoor('lobby:restrooms')`.
  This is the same door-state sync issue seen in the first pass. Sign, portal
  and threshold are correct; the leaf state is not.

Evidence: `floor1-qa-restrooms.png`.

### 4. Black band — capture artefact, not geometry

- Isometric capture hides the ceilings and the atrium upper volume by design,
  so the top of a low camera shot is black.
- With `&view=play` the cutaway is off. Looking up from the atrium floor shows
  the full upper gallery rings and the glazed skylight with its bronze ribs.
- The isometric chase shot still renders the wide camera, because the still
  probe draws the isometric frame; the ceiling check used the play-mode camera.

Evidence: `floor1-qa-atrium-chase.png` (isometric, black band) and
`floor1-qa-atrium-ceiling-up.png` (play mode, skylight visible).

### 5. Wing halls — improved

- The four wing halls now use the concourse finish: runner with bronze edge
  lines, pendant lights and end-wall name panels.
- Each hall gained a warm cove line down both long walls, a bronze-framed end
  wall with a cove wash, and planted corners.
- Planter and bench islands moved off the centre line, so the middle of each
  44 m hall stays a clear route.

Evidence: `floor1-qa-wing-{fashion,dining,ent,life}.png`.

### 6. Lounges

All four central lounges were captured. Evidence:
`floor1-qa-lounge-{fashion,dining,ent,life}.png`.

### 7. Lift banks

`LIFT BANK A` and `LIFT BANK B` entrance frames and signs render.
Evidence: `floor1-qa-lift-a.png`, `floor1-qa-lift-b.png`.

## Remaining defects

1. **Bank A and the Entertainment mouth overlap on the plan.** Both sit at the
   north centre. Bank A occupies x −5.6..5.6 in front of the 11.6 m opening,
   so it blocks the east half of that entrance. Walking access remains through
   the west half, but this needs a plan decision; it is not a code fix.
2. **Restroom leaf stays closed in the still** after the door API opens it.
3. **Door and room interaction** is covered by machine tests only; no browser
   click-through was run.
4. **Two-player movement and shared destination shells: not tested.** The
   session showed `Reconnecting…`; the realtime gateway was not available in
   this environment.
5. **Elevator ride and floor arrival: not tested.** Only the entrances were
   captured. No car was ridden.
6. **Android hardware: not tested.** Only a 390 × 844 browser viewport was
   rendered (`floor1-qa-mobile-*.png`). This is not an Android test.
7. **Actual collision and walkability in the scene: not tested by hand.**
   Machine walkability tests pass.

## Validation

- `npx tsc --noEmit` — 0
- `npm test` — see the commit message / run log
- `npm run build` — 0
- `node scripts/check-meridian-shells.mjs` — see log
- `npm run check:elevators` — see log

## Changed files

- `src/game/resort/resortBuilding.ts` — wing rigs removed, hall dressing hook,
  off-centre furniture islands.
- `src/game/resort/meridianAtrium.ts` — open portals, correct titles,
  threshold, wing hall dressing.
- `src/game/resort/meridianFinish.ts` — front-desk routing, reception feature
  wall.
- `src/App.tsx` — dev `&view=play` camera for ceiling QA.
- `server/test/door-collision.test.mjs`,
  `server/test/door-interaction-regression.test.mjs` — 25 lobby rigs, no wing
  rigs.
- `docs/screenshots/floor1-qa-*.png` — evidence.
