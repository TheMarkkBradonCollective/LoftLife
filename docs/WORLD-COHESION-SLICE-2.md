# World cohesion — slice 2 (venue lighting, M Street, catalog)

Follow-up to slice 1 (merged via PR #60). This slice stays on a **draft PR** until
explicitly approved for merge.

## In this slice

### Per-venue interior lighting

- `findCityVenueAt` resolves the active `VenueId` while `location === 'world'`.
- `sceneLighting.ts` applies venue-specific palettes (library, med deck, nightlife,
  cinema, market, etc.) instead of one hospitality rig for every in-world interior.

### M Street boulevard polish

- Warm median kerb and planting colours via `M_STREET_BOULEVARD`.
- Paired boulevard lampposts along the M Street kerb between intersections.

### Kenney visual replacements (catalog ids unchanged)

- `office_chair`, `kitchen_island`, `dresser` now render Kenney GLBs.

### Wardrobe shop

- Linen resort shirt, bermuda shorts, canvas messenger bag — catalog, types and
  lightweight avatar meshes.

## Next slices

- District storefront tint mesh splitting (per-block podium glass colour)
- Deeper facade PBR variety pass
- Additional Kenney batches for venue shells
- Before/after city screenshots