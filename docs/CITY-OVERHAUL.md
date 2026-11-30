# TheCity visual overhaul (v2)

Markk-approved direction: **redesign the lived city**, not only tune palettes.
The A–Z × 1–30 addressing system stays so taxi, transit and saves keep working,
but **block spans, district read and building massing may change** whenever
`npm run check:city` and landmark anchors remain valid.

## Art sources (licenses)

| Source | License | Use in TheCity |
| --- | --- | --- |
| Kenney modular buildings / city kits | **CC0-1.0** | District building shells, boulevard props |
| LoftLife procedural PBR textures | Project | Ground, facades where Kenney does not replace massing |
| Character Creator avatars | Project | Palette reference for materials (`loftlife-city` style group) |

Full Kenney provenance: `docs/KENNEY-ASSET-LIBRARY.md`, `public/models/kenney/LICENSE.txt`.

## Technical approach

1. **`cityLayout.ts`** — wider block spans (30–48 m diagonal), preserved venues/hotel/airport/clothing anchors.
2. **`cityKenneyBuildings.ts`** — async Kenney modular + city-commercial GLB shells on eligible blocks; procedural masses kept for collision.
3. **`cityStreetProps.ts`** — Kenney furniture lamps/benches on sidewalks (replaces primitive instancing).
4. **`cityVenueShells.ts`** — CC0 commercial GLB façades on all 11 public venues (interiors stay procedural).
5. **`cityArtDirection.ts` / `sceneLighting.ts` / sky dome** — warmer PBR, venue rigs, atmospheric gradients.
6. **`shared/transit-lines.mjs`** — single transit schedule for server + Worker (`server/test/transit-lines-parity.test.mjs`).
7. **`cityMaterial.ts` / PBR ground** — paver sidewalks, asphalt lane texture, granite curbs, grass swards; env reflections tuned per graphics tier.
8. **`cityHotelEntrance.ts`** — glass canopy, lobby wash, textured forecourt + carpet, Kenney planters.
9. **`cityNatureTrees.ts`** — Kenney oak/pine street trees on medium/high tiers (primitives on low).
10. **`cityPostProcessing.ts`** — bloom (+ SSAO on high) in `RoomViewport` when graphics quality allows.
11. **`?dev=capture-city&shot=<id>`** + **`npm run capture:city`** — gallery stills under `docs/screenshots/city-shot-*.png`. The capture route forces the high graphics tier (shadows, HDRI, PBR maps, bloom) even when the VM only has software GL. SSAO stays off on software renderers so the still can finish.
12. **Realism pass** — CC0 ambientCG ground/facade maps and a Poly Haven HDRI. See `docs/CITY-REALISM.md` and `public/textures/city/LICENSES.md`.

## Preserved flows (must not break)

- Grand Hotel lobby → elevator → suite journey
- Airport, clothing shop, plaza spawn and guest sessions
- Multiplayer positions, collision, mobile software-GL tier (Kenney cap on low quality)

## Validation

- `npm run check:city`
- `npm test` / `npm run lint`
- Optional: `npm run capture:city` (requires `npm run dev:full` on :3000 / API :8787)