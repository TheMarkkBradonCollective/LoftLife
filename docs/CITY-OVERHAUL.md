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
2. **`cityKenneyBuildings.ts`** — async Kenney GLB shells on eligible generic blocks; procedural masses kept for collision.
3. **`cityArtDirection.ts` / `sceneLighting.ts` / sky dome** — warmer PBR, venue rigs, atmospheric gradients.
4. **`npm run sync:landmarks`** after layout edits — Node + Worker transit parity.
5. **`scripts/capture-city-screenshot.mjs`** — headless Chrome capture for regression stills.

## Preserved flows (must not break)

- Grand Hotel lobby → elevator → suite journey
- Airport, clothing shop, plaza spawn and guest sessions
- Multiplayer positions, collision, mobile software-GL tier (Kenney cap on low quality)

## Validation

- `npm run check:city`
- `npm test` / `npm run lint`
- Optional: `npm run capture:city` (requires dev server on :5173)