# World cohesion — slice 2+ (complete scope on PR #61)

Delivered after PR **#60** merged to `main` and production Cloudflare deploy succeeded.

## Map, districts and M Street

- Warmer Character-Creator-aligned facade PBR palettes (`textures.ts`).
- District-driven facade style selection (`cityArtDirection.ts` + `worldBuilder.ts`).
- **Per-district retail podium tints** (entertainment neon emissive) instead of one global glass color.
- **M Street boulevard:** median materials, gateway signage, kerb lampposts, warm sidewalk accent bands on blocks facing the spine.
- Outdoor exposure / hemisphere fill from `CITY_ENVIRONMENT`.

## Venue interior lighting

- `findCityVenueAt` resolves venue id while `location === 'world'`.
- Per-venue hospitality / nightlife / clinical palettes in `sceneLighting.ts`.

## Transit anchor reconciliation

- `npm run sync:landmarks` regenerates `shared/city-landmarks.mjs`.
- Node + Worker share `taxi-destinations.mjs` / `transit-hubs.mjs`.
- Tests: hotel, airport, clothing store, and every taxi row vs landmarks.

## Catalog expansion

### Wardrobe (shared `character.mjs` + avatar meshes)

Slice 1: polo, denim jacket, flannel, fedora, visor, pendant, ring, crossbody.  
Slice 2: linen shirt, bermuda shorts, messenger; **vest, windbreaker, hoops, satchel**.

### Furniture (Kenney visuals, stable catalog ids)

Office chair, kitchen island, dresser, armchair, nightstand, wardrobe, dining table, fridge, bathtub — plus the prior hospitality/residential batch in `kenney-replacements.mjs`.

## Validation

- `npm run lint`
- `npm test` (217 tests)
- `npm run check:city`
- `npm run sync:landmarks`

## Known follow-ups (not blocking merge)

- `loveseat` keeps procedural mesh (no unique Kenney GLB without duplicating another item).
- Per-block storefront glass **texture** variation (tints are split by district mesh).
- Formal before/after screenshot gallery on physical mobile clients.
- Deeper geometry edits (block resizing) remain out of scope per CITY-MASTERPLAN grid lock.