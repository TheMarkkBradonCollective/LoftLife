# Floor 1 visual QA — 9 December 2026

Status: **not approved for merge.** The floor renders and can be captured, but
the pass found visual defects and several requested checks were not completed.

## How the captures were made

The cloud browser can render WebGL; the earlier "no WebGL" note was wrong. The
slow part was `Page.captureScreenshot`. I added a dev-only still-camera probe to
`RoomViewport` (`?dev=capture-interior`), which renders a frame and returns the
canvas PNG directly. All images below are real frames of the running game, not
concepts or plan drawings.

Camera positions are free (not the gameplay chase camera), so ceilings and the
atrium skylight are hidden by the isometric cutaway in some shots. That is a
capture artefact, not a missing ceiling in play.

## Captured

| Area | Files |
| --- | --- |
| Atrium, four angles | `floor1-atrium-nw/ne/sw/axis.png` |
| Atrium, rooms | `floor1-atrium-reception.png`, `-lounge`, `-bar`, `-stage`, `-lift-a`, `-lift-b`, `-restrooms` |
| Wing rows | `floor1-fashion-row.png`, `-dining-row`, `-entertainment-row`, `-lifestyle-row` |
| Wing lounges | `floor1-lounge-fashion/dining/entertainment/lifestyle.png` |
| Atrium → wing | `floor1-portal-fashion/dining/entertainment/lifestyle.png` |
| Wing → atrium | `floor1-transition-fashion/dining/entertainment/lifestyle.png` |

## Defects found

1. **Wing portals read as giant closed doors.** The four 5.4 × 4.2 m leaves fill
   the portal from the atrium. The plan calls these broad openings, not doors.
   Opening them through the door API did not change the rendered leaf.
2. **Reception is a blank brown mass.** The 14.4 × 3.2 m back wall has no sign,
   trim or finish and dominates the hall.
3. **Public restroom frontage was missing.** Fixed in this pass: public service
   rooms now get the normal shopfront (sign, bronze portal). Needs a re-capture
   from the atrium side to confirm.
4. **Black band above walls in eye-level shots.** The atrium upper volume and
   skylight are hidden by the cutaway. Confirm in the real chase camera.
5. **Wing halls are sparse.** Long empty floor, plain end walls, few lights.
6. **Lounge furniture not visible in the Fashion shot.** The camera faced the
   north shopfronts; the lounge seating sits on the far wall. Needs a dedicated
   shot before calling it missing.

## Not verified

- Desktop and Android/mobile layouts: no mobile capture was taken.
- Two-player movement and shared destination shells: not run in the browser.
- Elevator ride and floor access: only the unit tests and the two portal
  screenshots; no in-game ride.
- Collision and walkability in the rendered scene: machine tests only.

## Next actions

1. Replace the four wing door leaves with open portals (or open them by default
   and remove their collision).
2. Dress the reception back wall and add its sign.
3. Re-capture the restroom frontage and each lounge from the seating side.
4. Capture one mobile viewport and a two-client session.
5. Ride both banks and record the floor list.
