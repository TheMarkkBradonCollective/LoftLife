# World cohesion — slice 1 (interior camera & lighting)

This slice is the first increment toward the `plan.md` P1 world foundation work. It
does **not** change city block geometry or art direction yet; it fixes two player-facing
bugs called out in the cohesion brief.

## Fixed in this slice

### Hotel interior camera (lobby & hallway)

- Removed the partial azimuth clamps on the Grand Hotel lobby and floor hallways.
  Orbit now matches suites: full 360° with rotating wall cutaway.
- Lobby (32 m × 24 m) and hallway (24 m × 8.4 m) register perimeter walls into
  cutaway buckets so isometric orbit hides whichever wall blocks the view.
- `cutawayForCamera` accepts separate `halfX` / `halfZ` for non-square interiors.

### Independent interior lighting

- TheCity day/night/golden mood no longer bleeds into fixed interiors (lobby,
  hallway, airport, clothing store). Those spaces use a stable warm hospitality
  light rig.
- Suite and resident rooms still follow the player's chosen lighting mood.
- Outdoor `world` view still follows the shared city mood control.

## Validation

- `npm run lint` (tsc)
- `npm test` (includes `camera-modes` rectangular cutaway case)

## Next slices (not in this PR)

- District art pass: PBR materials, facade variety, M Street boulevard readability
- Venue interior lighting profiles (in-world building shells)
- Catalog clothing/accessory expansion aligned with Character Creator realism
- Transit coordinate reconciliation if layout edits touch hotel/airport anchors